/* Drawing the strands: which strand lies on top where, the order the pen takes, and the files. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    K = node ? require('./engine.js') : root.Knot,
    PR = node ? require('./prints.js') : root.Prints;
  const { min, max, abs, round, ceil, floor, hypot } = Math,
    N = 12,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const at3 = (b, t) => {
    const u = 1 - t,
      A = u * u * u,
      B = 3 * u * u * t,
      C = 3 * u * t * t,
      D = t * t * t;
    return [
      A * b[0][0] + B * b[1][0] + C * b[2][0] + D * b[3][0],
      A * b[0][1] + B * b[1][1] + C * b[2][1] + D * b[3][1],
    ];
  };
  function cut(b, t0, t1) {
    // the part of a cubic between t0 and t1
    const left = t => {
      const [p0, p1, p2, p3] = b,
        a = mix(p0, p1, t),
        m = mix(p1, p2, t),
        c = mix(p2, p3, t),
        d = mix(a, m, t),
        e = mix(m, c, t),
        f = mix(d, e, t);
      return [
        [p0, a, d, f],
        [f, e, c, p3],
      ];
    };
    if (t1 < 1) {
      b = left(t1)[0];
      t0 = t1 ? t0 / t1 : 0;
    }
    if (t0 > 0) b = left(t0)[1];
    return b;
  }
  class Track {
    // a chain of cubics measured by length
    constructor(B, cell = 40) {
      this.B = B;
      this.fine = cell;
      this.T = B.map(b => {
        const L = [0];
        let p = b[0];
        for (let i = 1; i <= N; i++) {
          const q = at3(b, i / N);
          L.push(L[i - 1] + hypot(q[0] - p[0], q[1] - p[1]));
          p = q;
        }
        return L;
      });
      this.C = [0];
      for (const t of this.T) this.C.push(this.C[this.C.length - 1] + t[N]);
      this.len = this.C[B.length];
    }
    find(s) {
      s = clamp(s, 0, this.len);
      const C = this.C;
      let a = 0,
        b = this.B.length;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        C[m] <= s ? (a = m) : (b = m);
      }
      const L = this.T[a],
        r = s - C[a];
      let i = 1;
      while (i < N && L[i] < r) i++;
      return [a, clamp((i - 1 + (r - L[i - 1]) / (L[i] - L[i - 1] || 1)) / N, 0, 1)];
    }
    at(s) {
      const [i, t] = this.find(s);
      return at3(this.B[i], t);
    }
    way(s) {
      const [i, t] = this.find(s),
        b = this.B[i],
        u = 1 - t,
        f = k => u * u * (b[1][k] - b[0][k]) + 2 * u * t * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k]);
      let x = f(0),
        y = f(1),
        l = hypot(x, y);
      if (l < 1e-9) {
        x = b[3][0] - b[0][0];
        y = b[3][1] - b[0][1];
        l = hypot(x, y) || 1;
      }
      const p = at3(b, t);
      return [p[0], p[1], -y / l, x / l];
    } // a point and the direction across the band
    slice(a, b) {
      const [i, t] = this.find(a),
        [j, u] = this.find(b);
      if (i == j) return [cut(this.B[i], t, u)];
      const o = t < 1 ? [cut(this.B[i], t, 1)] : [];
      for (let k = i + 1; k < j; k++) o.push(this.B[k]);
      if (u > 0) o.push(cut(this.B[j], 0, u));
      const wee = b => hypot(b[3][0] - b[0][0], b[3][1] - b[0][1]) < 0.012 * this.fine;
      while (o.length > 1 && wee(o[0])) o.shift();
      while (o.length > 1 && wee(o[o.length - 1])) o.pop();
      return o;
    } // a sliver at either end would have no clear direction
  }
  const n1 = x => (round(x * 10) / 10 || 0) + '',
    num = [0, 1, 2, 3].map(d => {
      const k = 10 ** d;
      return x => (round(x * k) / k || 0) + '';
    }),
    pt = (p, d = 1) => num[d](p[0]) + ' ' + num[d](p[1]);
  const data = (B, close, d = 1) =>
    B.length
      ? 'M' +
        pt(B[0][0], d) +
        B.map(b => 'C' + pt(b[1], d) + ' ' + pt(b[2], d) + ' ' + pt(b[3], d)).join('') +
        (close ? 'Z' : '')
      : ''; // d: decimals

  function room(knot, cell) {
    // how close strands come to one another: from the middle of each gap to the nearest other strand
    const c = cell / 2,
      H = new Map(),
      at = p => (floor(p[0] / c) * 73856093) ^ (floor(p[1] / c) * 19349663),
      o = [];
    knot.strands.forEach((s, i) =>
      s.pts.forEach((p, j) => {
        const k = at(p),
          l = H.get(k);
        l ? l.push(i, j) : H.set(k, [i, j]);
      }),
    );
    knot.strands.forEach((s, i) =>
      s.passes.forEach((p, a) => {
        if (s.open && a == s.passes.length - 1) return;
        const g = (((s.passes[(a + 1) % s.passes.length].s - p.s) % s.len) + s.len) % s.len || s.len,
          z = (p.s + g / 2) % s.len;
        let lo = 0,
          hi = s.cum.length - 1,
          d = c;
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          s.cum[m] <= z ? (lo = m) : (hi = m);
        }
        const q = s.pts[lo];
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++) {
            const l = H.get(at([q[0] + x * c, q[1] + y * c]));
            if (l)
              for (let k = 0; k < l.length; k += 2) {
                const t = knot.strands[l[k]];
                if (l[k] == i) {
                  const e = abs(t.cum[l[k + 1]] - z);
                  if (min(e, s.len - e) < g * 0.75) continue;
                }
                const w = t.pts[l[k + 1]];
                d = min(d, hypot(w[0] - q[0], w[1] - q[1]));
              }
          }
        o.push(d);
      }),
    );
    o.sort((a, b) => a - b);
    return o.length ? o[floor(o.length * 0.12)] : c;
  }
  const below = (knot, x, far) => {
    const c = knot.crossings[x].under,
      U = knot.strands[c.k],
      n = U.pts.length - 1,
      o = [];
    let lo = 0,
      hi = n;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      U.cum[m] <= c.s ? (lo = m) : (hi = m);
    }
    if (U.open && U.cum[n] - c.s < 1e-6) o.push([U.pts[n - 1], U.pts[n]]);
    for (const f of [1, -1])
      for (let i = f > 0 ? lo : lo - 1, k = 0; k < n; i += f, k++) {
        if (U.open && (i < 0 || i >= n)) break;
        const j = (i + n) % n,
          d = abs(U.cum[j] - c.s);
        if (min(d, U.len - d) > far) break;
        o.push([U.pts[j], U.pts[j + 1]]);
      }
    return o;
  }; // the lower strand near a crossing
  function clear(T, s, r, g, low) {
    // have both corners of a gap that ends at s left the lower strand?
    const p = T.at(s),
      a = T.at(max(0, s - 0.2)),
      b = T.at(min(T.len, s + 0.2)),
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      x = (-(b[1] - a[1]) / l) * (r + g),
      y = ((b[0] - a[0]) / l) * (r + g);
    for (const f of [1, -1]) {
      const q = [p[0] + f * x, p[1] + f * y];
      for (const [A, B] of low) {
        const dx = B[0] - A[0],
          dy = B[1] - A[1],
          t = clamp(((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        if (hypot(A[0] + t * dx - q[0], A[1] + t * dy - q[1]) < r) return false;
      }
    }
    return true;
  }
  const thinner = (knot, cell, st) =>
    knot.dense
      ? 1
      : clamp(
          min(
            room(knot, cell) / (0.85 * (st.w / 2 + st.b) * cell),
            knot.fit ? knot.fit / ((st.w / 2 + st.b + st.g) * cell) : 1,
            knot.tight ? max(0.7, knot.tight / ((st.w + 0.9 * st.b) * cell)) : 1,
          ),
          knot.fit ? 0.2 : 0.45,
          1,
        ); // knot.fit: the widest half ribbon, gap included, that fits between a crossing and the next sharp corner; knot.tight: how near two bands come to one another in a crowded place
  function plan(knot, cell, st, fixed) {
    // fixed: a thinning to use whatever the drawing looks like, so that a moving picture does not breathe
    if (knot.strands.some(s => s.top) && !knot.strands.every(s => s.top)) {
      const k = { strands: [], crossings: [], graph: { V: [], E: [] }, dense: knot.dense },
        t = fixed || thinner(knot, cell, st);
      const top = knot.strands.filter(s => s.top),
        f = plan({ ...k, join: knot.join, strands: top }, cell, st, t);
      return stack([
        Object.assign(plan({ ...knot, strands: knot.strands.filter(s => !s.top) }, cell, st, t), {
          clip: top.map(s => s.bez),
          box: f.box,
        }),
        f,
      ]);
    } // a frame lies on everything that ends at it
    const thin = fixed || thinner(knot, cell, st),
      d = knot.dense,
      W = d ? d * clamp(0.72 + 0.36 * st.w, 0.6, 0.9) : st.w * cell * thin,
      B = d ? (st.b ? 0.045 * d : 0) : st.b * cell * thin,
      G = d ? (st.g ? 0.03 * d : 0) : st.g * cell * thin; // crowded drawings get a thinner ribbon; the threads of a cloth lie close together
    let box = [Infinity, Infinity, -Infinity, -Infinity];
    const strands = knot.strands
      .map((s, idx) => {
        const t = new Track(s.bez),
          P = s.passes
            .map(p => ({ x: p.x, over: p.over, s: p.b >= s.bez.length ? (s.open ? t.len : 0) : t.C[p.b] }))
            .sort((a, b) => a.s - b.s),
          n = P.length;
        const op = !!s.open;
        let s0 = 0;
        const hid = P.filter(p => !p.over);
        if (hid.length && !op)
          s0 = hid.reduce(
            (a, p) => {
              const z = t.at(p.s),
                v = z[1] + z[0] * 0.2;
              return v < a[0] ? [v, p.s] : a;
            },
            [Infinity, 0],
          )[1]; // begin and end underneath another strand, where the join cannot be seen
        else if (n && !op) {
          let best = Infinity;
          P.forEach((p, i) => {
            const q = P[(i + 1) % n],
              g = (q.s - p.s + t.len) % t.len || t.len,
              m = (p.s + g / 2) % t.len,
              z = t.at(m),
              e = cell * 0.03,
              u = t.at(max(0, m - e)),
              w = t.at(min(t.len, m + e)),
              tip =
                (z[0] - u[0]) * (w[0] - z[0]) + (z[1] - u[1]) * (w[1] - z[1]) <
                0.9 * hypot(z[0] - u[0], z[1] - u[1]) * hypot(w[0] - z[0], w[1] - z[1]),
              v = z[1] + z[0] * 0.2 + (tip ? 1e6 : 0);
            if (v < best) {
              best = v;
              s0 = m;
            }
          });
        }
        const [i, u] = t.find(s0),
          R = op ? s.bez.slice() : [];
        if (!op) {
          if (u < 1) R.push(cut(s.bez[i], u, 1));
          for (let k = 1; k < s.bez.length; k++) R.push(s.bez[(i + k) % s.bez.length]);
          if (u > 0) R.push(cut(s.bez[i], 0, u));
        }
        const T = new Track(R, cell);
        if (!op) P.forEach(p => (p.s = (((p.s - s0 + t.len) % t.len) * T.len) / t.len));
        P.sort((a, b) => a.s - b.s);
        const patches = [],
          reach = p => (W / 2 + B + G) / max(0.42, knot.crossings[p.x].sin);
        P.forEach((p, k) => {
          if (!p.over) return;
          if (knot.join == 'miter') {
            const q = below(knot, p.x, 1)[0],
              a = T.at(max(0, p.s - 0.5)),
              b = T.at(min(T.len, p.s + 0.5)),
              l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
              m = hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1,
              u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
              v = [(q[1][0] - q[0][0]) / m, (q[1][1] - q[0][1]) / m],
              sin = max(0.2, abs(u[0] * v[1] - u[1] * v[0])),
              h = (W / 2 + B + 0.4) / sin;
            patches.push({ x: p.x, s: p.s, a: p.s - h, b: p.s + h, M: knot.crossings[p.x].p, u, v, sin });
            return;
          } // straight over straight: a parallelogram
          const a = k ? p.s - P[k - 1].s : p.s * 2,
            b = k < n - 1 ? P[k + 1].s - p.s : (T.len - p.s) * 2,
            h = reach(p) + cell * 0.04,
            low = below(knot, p.x, 2.5 * h);
          const end = (f, d, q, edge) => {
            const rim = op ? 0 : 1.6,
              lo = max(0, min(h, d * 0.46, edge - rim)),
              hi = min(3 * h, edge - rim, q ? d - reach(q) - cell * 0.015 : 1e9);
            let t = lo;
            while (t < hi && !clear(T, p.s + f * t, W / 2 + B, G, low)) t += cell * 0.02;
            return p.s + f * (t > lo ? min(t, max(lo, hi)) : lo);
          }; // on a bend the gap runs on until the strand below is cut right across
          patches.push({
            x: p.x,
            s: p.s,
            a: end(-1, k ? a : op ? 1e9 : p.s + T.len - P[n - 1].s, op && !k ? null : P[(k + n - 1) % n], p.s),
            b: end(
              1,
              k < n - 1 ? b : op ? 1e9 : T.len - p.s + P[0].s,
              op && k == n - 1 ? null : P[(k + 1) % n],
              T.len - p.s,
            ),
          });
        });
        for (const b of R)
          for (const q of b) box = [min(box[0], q[0]), min(box[1], q[1]), max(box[2], q[0]), max(box[3], q[1])];
        return {
          track: T,
          len: T.len,
          patches,
          passes: P,
          open: op,
          top: !!s.top,
          ...(s.seen ? { seen: s.seen } : {}),
          ink: s.ink,
          rim: s.rim,
          bare: s.bare,
          ci: s.ci,
          k: idx,
          W,
          B,
        };
      })
      .sort((a, b) => b.len - a.len);
    strands.forEach((s, i) => {
      const c = s.ink || st.colors[(s.ci == null ? i : s.ci) % st.colors.length];
      s.color = PR.tint(c);
      s.print = s.bare ? null : PR.of(c);
      if (s.rim) s.rim = PR.tint(s.rim);
    });
    if (!strands.length) box = [-1, -1, 1, 1];
    const e = W / 2 + B;
    return {
      strands,
      W,
      B,
      G,
      cell,
      st,
      join: knot.join || 'round',
      cap: knot.strands.some(s => s.loose) ? 'round' : 'butt',
      flat: !B && !G && new Set(strands.map(s => s.color)).size < 2,
      box: [box[0] - e, box[1] - e, box[2] + e, box[3] + e],
      total: strands.reduce((a, s) => a + s.len, 0),
      knot,
    };
  }
  function join(knots) {
    // several weaves as one, for everything that only looks
    const o = { strands: [], crossings: [], graph: { V: [], E: [] }, less: knots.some(k => k.less) };
    for (const k of knots) {
      const s = o.strands.length,
        x = o.crossings.length,
        v = o.graph.V.length;
      o.strands.push(...k.strands.map(t => ({ ...t, passes: t.passes.map(p => ({ ...p, x: p.x + x })) })));
      o.crossings.push(
        ...k.crossings.map(c => ({
          ...c,
          over: { ...c.over, k: c.over.k + s },
          under: { ...c.under, k: c.under.k + s },
        })),
      );
      o.graph.V.push(...k.graph.V);
      o.graph.E.push(...k.graph.E.map(e => ({ ...e, a: e.a + v, b: e.b + v })));
    }
    return o;
  }
  function stack(parts) {
    // weaves of different size in one picture, the later ones on top
    parts = parts.flatMap(p => p.parts || [p]);
    if (parts.length < 2) return parts[0];
    const box = [0, 1, 2, 3].map(i => (i < 2 ? min : max)(...parts.map(p => p.box[i]))),
      over = [];
    const seen = parts.map(p => {
      const h = new Set(),
        g = p.cell / 2;
      for (const s of p.knot.strands) for (const q of s.pts) h.add(floor(q[0] / g) + ',' + floor(q[1] / g));
      return [h, g];
    }); // which of them touch
    parts.forEach((p, j) => {
      for (let i = 0; i < j; i++) {
        const [h, g] = seen[i],
          b = parts[i].box;
        if (p.box[0] > b[2] || b[0] > p.box[2] || p.box[1] > b[3] || b[1] > p.box[3]) continue;
        if (
          p.knot.strands.some(s =>
            s.pts.some((q, n) => {
              if (n % 3) return false;
              const x = floor(q[0] / g),
                y = floor(q[1] / g);
              for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) if (h.has(x + a + ',' + (y + c))) return true;
              return false;
            }),
          )
        )
          over.push([i, j]);
      }
    });
    const strands = parts.flatMap(p => p.strands);
    return {
      parts,
      over,
      strands,
      W: parts[0].W,
      B: parts[0].B,
      G: parts[0].G,
      cell: parts[0].cell,
      st: parts[0].st,
      flat: false,
      box,
      total: strands.reduce((a, s) => a + s.len, 0),
      knot: join(parts.map(p => p.knot)),
    };
  }
  const veil = new WeakMap(),
    under = (P, hide, halo) =>
      !hide && !halo
        ? P
        : P.parts
          ? { ...P, parts: P.parts.map(q => under(q, hide, halo)) }
          : { ...P, hide, halo: halo ? 0.5 * P.cell : 0, of: P },
    big = 'M-1e5-1e5H1e5V1e5H-1e5Z',
    shade = h =>
      big +
      h
        .filter(l => l.length > 2)
        .map(l => 'M' + l.map(p => pt(p, 2)).join('L') + 'Z')
        .join(''),
    veiled = h => {
      let v = veil.get(h);
      if (!v) veil.set(h, (v = new Path2D(shade(h))));
      return v;
    }; // a plan that is hidden where other shapes lie on it; halo: a rim of ground round a shape that lies on others
  function progress(P, u, together) {
    u = clamp(u, 0, 1);
    if (together) return P.strands.map(s => s.len * u);
    let r = u * P.total;
    return P.strands.map(s => {
      const x = clamp(r, 0, s.len);
      r -= s.len;
      return u >= 1 ? s.len : x;
    });
  }
  function timeline(sec, steps) {
    const E = steps
      ? [
          ['shape', 0.1],
          ['graph', 0.16],
          ['cross', 0.08],
          ['trace', 0.66],
        ]
      : [['trace', 1]];
    let z = 0;
    const S = E.map(([name, f]) => ({ name, a: z * sec, b: (z += f) * sec }));
    S[S.length - 1].b = sec;
    return {
      sec,
      S,
      at(t) {
        const o = { shape: 1, graph: steps ? 1 : 0, cross: steps ? 1 : 0, trace: 0 };
        for (const s of S) o[s.name] = clamp((t - s.a) / (s.b - s.a), 0, 1);
        o.phase = t >= sec - 1e-9 ? 'done' : (S.find(s => t < s.b - 1e-9) || S[S.length - 1]).name;
        return o;
      },
    };
  }

  const quad = (P, z, k, to) => {
    const w = [P.W / 2 + P.B + P.G, P.W / 2 + P.B, P.W / 2][k] / z.sin,
      h = (P.W / 2 + P.B + 0.4 + EDGE[k]) / z.sin,
      e = to == null ? h : min(h, to - z.s);
    return [
      [-h, -w],
      [e, -w],
      [e, w],
      [-h, w],
    ].map(([a, b]) => [z.M[0] + z.u[0] * a + z.v[0] * b, z.M[1] + z.u[1] * a + z.v[1] * b]);
  }; // k: 0 gap, 1 outline, 2 ribbon
  const EDGE = [0, 0.5, 1.3]; // halo, outline and fill each reach a little further, so no seam shows
  /* ---------- prints: laid along the strand, so that a crossing can repaint exactly its own part ---------- */
  function rail(P, s) {
    // (distance along, -1..1 across) -> point
    if (s.rail) return s.rail;
    const T = s.track,
      h = P.W / 2,
      L = s.len,
      wrap = x => (s.open ? clamp(x, 0, L) : x < 0 ? x + L : x > L ? x - L : x);
    if (P.join == 'miter')
      return (s.rail = (x, t) => {
        const q = T.way(wrap(x));
        return [q[0] + q[2] * h * t, q[1] + q[3] * h * t];
      });
    const n = max(4, ceil(L / (P.W * 0.22))),
      A = new Float64Array(4 * (n + 1));
    for (let i = 0; i <= n; i++) A.set(T.way((L * i) / n), 4 * i);
    return (s.rail = (x, t) => {
      const z = (wrap(x) / L) * n,
        i = min(n - 1, floor(z)),
        f = z - i,
        a = 4 * i,
        w = k => A[a + k] + (A[a + 4 + k] - A[a + k]) * f;
      return [w(0) + w(2) * h * t, w(1) + w(3) * h * t];
    });
  }
  function press(P, s, pen, lo, hi, kap = 0) {
    // the print between lo and hi; without them all of it
    const C = s.cells || (s.cells = PR.lay(s.print.p, P.W, s.len, !s.open)),
      at = rail(P, s),
      all = lo == null && !s.open;
    if (lo == null) {
      lo = 0;
      hi = s.len;
    }
    const e = abs(kap);
    if (s.reach == null) s.reach = C.reduce((m, c) => max(m, c.b - c.a), 0);
    let i = 0,
      j = C.length;
    while (i < j) {
      const m = (i + j) >> 1;
      C[m].a < lo - e - s.reach ? (i = m + 1) : (j = m);
    }
    for (; i < C.length && (all || C[i].a < hi + e); i++)
      for (const Q of all ? [C[i].P] : PR.clip(C[i], lo, hi, kap)) {
        for (let k = 0; k < Q.length; k++) {
          const [x, y] = at(Q[k][0], Q[k][1]);
          k ? pen.lineTo(x, y) : pen.moveTo(x, y);
        }
        pen.closePath();
      }
  }
  function pressOver(P, s, pen, z, to) {
    // the print on a crossing where this strand is on top, a little longer than the band there, so that no seam shows
    if (!z.M) return press(P, s, pen, max(0, z.a - EDGE[2] - 0.7), min(s.len, to == null ? z.b + EDGE[2] + 0.7 : to));
    const h = (P.W / 2 + P.B + 0.4 + EDGE[2] + 0.7) / z.sin,
      n = [-z.u[1], z.u[0]],
      across = z.v[0] * n[0] + z.v[1] * n[1];
    press(
      P,
      s,
      pen,
      z.s - h,
      z.s + (to == null ? h : min(h, to - z.s)),
      ((P.W / 2) * (z.u[0] * z.v[0] + z.u[1] * z.v[1])) / (across || 1),
    );
  }
  class Ink {
    constructor(d) {
      this.k = 10 ** d;
      this.s = '';
    }
    p(x, y) {
      return [round(x * this.k), round(y * this.k)];
    }
    n(v) {
      return (v / this.k || 0) + '';
    }
    moveTo(x, y) {
      const q = (this.q = this.p(x, y));
      this.s += 'M' + this.n(q[0]) + ' ' + this.n(q[1]) + 'l';
      this.first = true;
    }
    lineTo(x, y) {
      const q = this.p(x, y),
        a = q[0] - this.q[0],
        b = q[1] - this.q[1];
      if (!a && !b) return;
      this.s += (this.first || a < 0 ? '' : ' ') + this.n(a) + (b < 0 ? '' : ' ') + this.n(b);
      this.q = q;
      this.first = false;
    }
    closePath() {
      this.s = this.first ? this.s.slice(0, this.s.lastIndexOf('M')) : this.s + 'z';
    }
  } // short paths: every step from the last point
  const stamped = (P, s, d, f) => {
    const k = new Ink(d);
    f(k);
    return k.s ? `<path fill="${s.print.d}" d="${k.s}"/>` : '';
  };
  /* ---------- canvas ---------- */
  const clipData = P => P.clip.map(B => data(B, true, 2)).join(''),
    inside = (F, P, id, defs, body) => {
      const wrap = (k, d) => {
        defs.push(`<clipPath id="${k}"><path clip-rule="evenodd" d="${d}"/></clipPath>`);
        body = `<g clip-path="url(#${k})">${body}</g>`;
      };
      if (P.clip) wrap(id, clipData(P));
      (P.hide || []).forEach((h, i) => wrap(id + 'h' + i, shade(h)));
      return body;
    }; // what lies under a frame ends at its middle line
  const lines = P =>
    P.of
      ? lines(P.of)
      : P.cv ||
        (P.cv = P.strands.map(s => ({
          base: new Path2D(data(s.track.B, !s.open, 3)),
          n: 0,
          done: [0, 1, 2, 3].map(() => new Path2D()),
        })));
  const turns = P =>
    [s => s.color, s => s.rim || P.st.ink].map(f => {
      const m = new Map();
      P.strands.forEach((s, i) => {
        const k = f(s);
        (m.get(k) || m.set(k, []).get(k)).push(i);
      });
      return [...m.values()].flat();
    }); // colour by colour, as in the vector file, so that the edges of neighbours meet in the same way everywhere
  function paint(c, P, prog) {
    // strands only, on an empty layer
    if (P.parts) {
      let i = 0;
      P.parts.forEach((q, n) => {
        const g = prog && prog.slice(i, (i += q.strands.length));
        if (g && !g.some(x => x > 0)) return;
        if (P.over.some(o => o[1] == n)) {
          c.globalCompositeOperation = 'destination-out';
          c.lineJoin = q.join;
          c.miterLimit = 4;
          c.lineCap = q.cap;
          c.strokeStyle = '#000';
          c.lineWidth = q.W + 2 * q.B + 2 * q.G + (q.halo || 0);
          const Q = lines(q);
          q.strands.forEach((s, k) => {
            const z = g ? g[k] : s.len;
            if (z <= 0) return;
            c.setLineDash(z < s.len - 0.01 ? [z, s.len * 2] : []);
            c.stroke(Q[k].base);
          });
          c.setLineDash([]);
          c.globalCompositeOperation = 'source-over';
        }
        paint(c, q, g);
      });
      return;
    }
    if (P.of) {
      c.save();
      for (const h of P.hide || []) c.clip(veiled(h), 'evenodd');
      paint(c, P.of, prog);
      c.restore();
      return;
    }
    const Q = lines(P);
    if (P.clip) {
      const { clip, ...q } = P;
      c.save();
      c.clip(P.cut || (P.cut = new Path2D(clipData(P))), 'evenodd');
      paint(c, P.bare || (P.bare = q), prog);
      c.restore();
      return;
    }
    c.lineJoin = P.join;
    c.miterLimit = 4;
    c.lineCap = P.cap;
    const live = [],
      stroke = (path, w, col) => {
        c.lineWidth = w;
        c.strokeStyle = col;
        c.stroke(path);
      };
    const base = (w, col) =>
      P.strands.forEach((s, i) => {
        const p = prog ? prog[i] : s.len;
        if (p <= 0) return;
        if (p < s.len - 0.01) c.setLineDash([p, s.len * 2]);
        else c.setLineDash([]);
        stroke(Q[i].base, w, col ? s.rim || col : s.color);
      });
    const M = c.getTransform ? c.getTransform() : null,
      printed = P.strands.some(s => s.print) && (!M || P.W * hypot(M.a, M.b) > 3.4); // too small to see is not printed
    if (P.B) base(P.W + 2 * P.B, P.st.ink);
    base(P.W);
    c.setLineDash([]);
    c.lineCap = 'butt';
    if (printed)
      P.strands.forEach((s, i) => {
        if (!s.print) return;
        const q = Q[i],
          p = prog ? prog[i] : s.len;
        if (p <= 0) return;
        let path = q.print;
        if (p < s.len - 0.01) press(P, s, (path = new Path2D()), 0, p);
        else if (!path) press(P, s, (path = q.print = new Path2D()));
        c.fillStyle = s.print.d;
        c.fill(path);
      });
    if (P.flat) return;
    P.strands.forEach((s, i) => {
      const q = Q[i],
        p = prog ? prog[i] : s.len;
      let n = 0;
      while (n < s.patches.length && s.patches[n].b <= p) n++;
      if (n < q.n) {
        q.n = 0;
        q.done = [0, 1, 2, 3].map(() => new Path2D());
      }
      for (; q.n < n; q.n++) {
        const z = s.patches[q.n];
        EDGE.forEach((e, k) => q.done[k].addPath(new Path2D(patch(P, s, z, k, 3))));
        if (s.print) pressOver(P, s, q.done[3], z);
      }
      const z = s.patches[n];
      if (z && z.a < p)
        live.push([
          i,
          z.M
            ? EDGE.map((_, k) => new Path2D(patch(P, s, z, k, 3, p)))
            : new Path2D(data(s.track.slice(z.a, p), false, 3)),
          z,
          p,
        ]);
    });
    const each = (k, f) => {
        for (const i of (P.turns || (P.turns = turns(P)))[k == 1 ? 1 : 0]) if (Q[i].n) f(Q[i].done[k], i);
        live.forEach(([i, a]) => f(Array.isArray(a) ? a[k] : a, i));
      },
      solid = P.join == 'miter',
      lay = (a, w, col) => {
        if (!solid) return stroke(a, w, col);
        c.fillStyle = col;
        c.fill(a);
      };
    if (P.G) {
      c.globalCompositeOperation = 'destination-out';
      each(0, a => lay(a, P.W + 2 * P.B + 2 * P.G, '#000'));
      c.globalCompositeOperation = 'source-over';
    }
    if (P.B) each(1, (a, i) => lay(a, P.W + 2 * P.B, P.strands[i].rim || P.st.ink));
    each(2, (a, i) => lay(a, P.W, P.strands[i].color));
    if (printed) {
      P.strands.forEach((s, i) => {
        if (s.print && Q[i].n) {
          c.fillStyle = s.print.d;
          c.fill(Q[i].done[3]);
        }
      });
      for (const [i, , z, p] of live) {
        const s = P.strands[i];
        if (!s.print) continue;
        const a = new Path2D();
        pressOver(P, s, a, z, p);
        c.fillStyle = s.print.d;
        c.fill(a);
      }
    }
  }

  /* ---------- SVG ---------- */
  function frame(P, o) {
    const p = o.pad == null ? P.cell * 0.8 : o.pad,
      b = o.box || [P.box[0] - p, P.box[1] - p, P.box[2] + p, P.box[3] + p];
    return [b[0], b[1], b[2] - b[0], b[3] - b[1]].map(x => +n1(x));
  }
  const head = (F, bg, extra = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${F.join(' ')}" width="${round(F[2])}" height="${round(F[3])}">${extra}${bg ? `<rect x="${F[0]}" y="${F[1]}" width="${F[2]}" height="${F[3]}" fill="${bg}"/>` : ''}`;
  const maskOf = (F, inner, id = 'under') =>
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="${F[0]}" y="${F[1]}" width="${F[2]}" height="${F[3]}"><rect x="${F[0]}" y="${F[1]}" width="${F[2]}" height="${F[3]}" fill="#fff"/>${inner}</mask>`;
  const patch = (P, s, p, k, d, to) =>
      p.M
        ? 'M' +
          quad(P, p, k, to)
            .map(q => pt(q, d))
            .join('L') +
          'Z'
        : data(s.track.slice(p.a - EDGE[k], to == null ? p.b + EDGE[k] : to), false, d),
    gapOf = P => n2(P.W + 2 * P.B + 2 * P.G);
  function svg(P, o) {
    const F = frame(P, o),
      bg = o.bg === undefined ? P.st.bg : o.bg,
      parts = P.parts || [P],
      over0 = P.over || [],
      defs = [],
      body = [];
    parts.forEach((P, n) => {
      const solid = P.join == 'miter',
        lay = (d, c, w) =>
          solid ? `<path d="${d}" fill="${c}"/>` : `<path d="${d}" stroke="${c}" stroke-width="${n2(w)}"/>`,
        by = (f, top, rim) => {
          const m = new Map(),
            w = rim ? P.W + 2 * P.B : P.W;
          for (const s of P.strands) {
            const c = rim ? s.rim || P.st.ink : s.color;
            m.set(c, (m.get(c) || '') + f(s));
          }
          return [...m]
            .map(([c, d]) => (!d ? '' : top ? lay(d, c, w) : `<path d="${d}" stroke="${c}" stroke-width="${n2(w)}"/>`))
            .join('');
        };
      const dp = P.cell < 24 ? 2 : 1,
        over = (s, k) => s.patches.map(p => patch(P, s, p, k, dp)).join(''),
        g = `<g fill="none" stroke-linejoin="${P.join}"`,
        mask = !P.flat && P.G,
        id = 'under' + (n || '');
      if (mask)
        defs.push(
          maskOf(
            F,
            solid
              ? lay(P.strands.map(s => over(s, 0)).join(''), '#000')
              : `<path d="${P.strands.map(s => over(s, 0)).join('')}" fill="none" stroke="#000" stroke-width="${gapOf(P)}" stroke-linejoin="${P.join}"/>`,
            id,
          ),
        );
      const cap = P.cap == 'round' ? ' stroke-linecap="round"' : '';
      let r = `${g}${cap}${mask ? ` mask="url(#${id})"` : ''}>${P.B ? by(s => data(s.track.B, !s.open, dp), false, true) : ''}${by(s => data(s.track.B, !s.open, dp))}${P.strands.map(s => (s.print ? stamped(P, s, dp, k => press(P, s, k)) : '')).join('')}</g>`;
      if (!P.flat)
        r += `${g}>${P.B ? by(s => over(s, 1), true, true) : ''}${by(s => over(s, 2), true)}${P.strands.map(s => (s.print ? stamped(P, s, dp, k => s.patches.forEach(z => pressOver(P, s, k, z))) : '')).join('')}</g>`;
      r = inside(F, P, 'in' + (n || ''), defs, r);
      body.push(
        clearing(
          n,
          parts,
          F,
          defs,
          over0,
          q =>
            q.strands
              .map(
                s =>
                  `<path d="${data(s.track.B, !s.open, dp)}" fill="none" stroke="#000" stroke-width="${n2(q.W + 2 * q.B + 2 * q.G + (q.halo || 0))}" stroke-linejoin="${q.join}"${q.cap == 'round' ? ' stroke-linecap="round"' : ''}/>`,
              )
              .join(''),
          r,
        ),
      );
    });
    return head(F, bg, defs.length ? `<defs>${defs.join('')}</defs>` : '') + (o.under || '') + body.join('') + '</svg>'; // o.under: something ready to lie beneath it all
  }
  function clearing(n, parts, F, defs, over, draw, r) {
    const up = over.filter(q => q[0] == n).map(q => parts[q[1]]);
    if (!up.length) return r;
    defs.push(maskOf(F, up.map(draw).join(''), 'clear' + n));
    return `<g mask="url(#clear${n})">${r}</g>`;
  } // a weave gives way to the ones that lie on it
  const cast = P =>
    (P.parts || [])
      .map((q, n) =>
        !P.over.some(o => o[1] == n)
          ? ''
          : q.strands
              .map(
                s =>
                  `<path d="${data(s.track.B, !s.open, 1)}" fill="none" stroke="#000" stroke-width="${n2(q.W + 2 * q.B + 2 * q.G + (q.halo || 0))}" stroke-linejoin="${q.join}"/>`,
              )
              .join(''),
      )
      .join(''); // the room that weaves on top take from what lies beneath
  const n2 = x => +x.toFixed(2);
  function svgAnimated(P, o) {
    const F = frame(P, o),
      bg = o.bg === undefined ? P.st.bg : o.bg,
      T = timeline(o.seconds || 6, !!o.steps),
      tr = T.S[T.S.length - 1],
      D = tr.b - tr.a,
      parts = P.parts || [P],
      over0 = P.over || [],
      sec = x => +x.toFixed(3),
      defs = [],
      body = [],
      total = P.total;
    let z = 0;
    const when = parts.map(q =>
      q.strands.map(s => {
        const a = o.together ? 0 : z / total,
          k = o.together ? 1 : s.len / total;
        z += s.len;
        return { a, k, t: `style="animation-duration:${sec(k * D)}s;animation-delay:${sec(tr.a + a * D)}s"` };
      }),
    );
    parts.forEach((P, n) => {
      const w = n2(P.W),
        W = n2(P.W + 2 * P.B),
        H = gapOf(P),
        dp = P.cell < 24 ? 2 : 1;
      let halo = '',
        b1 = '',
        b2 = '',
        b3 = '',
        o1 = '',
        o2 = '',
        o3 = '';
      const id = 'under' + (n || '');
      P.strands.forEach((s, i) => {
        const { a, k, t } = when[n][i],
          d = data(s.track.B, !s.open, dp),
          line = (c, w) => `<path class="s" pathLength="1" d="${d}" stroke="${c}" stroke-width="${w}" ${t}/>`;
        const rim = s.rim || P.st.ink;
        if (P.B) b1 += line(rim, W);
        b2 += line(s.color, w);
        const at_ = x => `class="p" style="animation-delay:${sec(tr.a + (a + k * min(1, x / s.len)) * D)}s"`;
        if (s.print) {
          const n = max(1, ceil(s.len / (P.W * 4)));
          for (let j = 0; j < n; j++) {
            const q = stamped(P, s, dp, p => press(P, s, p, (s.len * j) / n, (s.len * (j + 1)) / n));
            if (q) b3 += q.replace('<path', `<path ${at_((s.len * (j + 1)) / n)}`);
          }
        }
        if (P.flat) return;
        for (const p of s.patches) {
          const q = `class="p" style="animation-delay:${sec(tr.a + (a + (k * p.s) / s.len) * D)}s"`;
          const lay = (k, c, w, more = '') =>
            `<path ${q} d="${patch(P, s, p, k, dp)}"` +
            (p.M ? ` fill="${c}"/>` : `${more} stroke="${c}" stroke-width="${w}"/>`);
          if (P.G) halo += lay(0, '#000', H, ' fill="none"');
          if (P.B) o1 += lay(1, rim, W);
          o2 += lay(2, s.color, w);
          if (s.print) {
            const v = stamped(P, s, dp, k => pressOver(P, s, k, p));
            if (v) o3 += v.replace('<path', `<path ${q}`);
          }
        }
      });
      if (halo) defs.push(maskOf(F, halo, id));
      body.push(
        clearing(
          n,
          parts,
          F,
          defs,
          over0,
          q =>
            q.strands
              .map(
                (s, i) =>
                  `<path class="s" pathLength="1" d="${data(s.track.B, !s.open, dp)}" fill="none" stroke-linejoin="${q.join}" stroke="#000" stroke-width="${n2(q.W + 2 * q.B + 2 * q.G + (q.halo || 0))}" ${when[parts.indexOf(q)][i].t}/>`,
              )
              .join(''),
          inside(
            F,
            P,
            'in' + (n || ''),
            defs,
            `<g fill="none" stroke-linejoin="${P.join}"${P.cap == 'round' ? ' stroke-linecap="round"' : ''}${halo ? ` mask="url(#${id})"` : ''}>${b1}${b2}${b3}</g><g fill="none" stroke-linejoin="${P.join}">${o1}${o2}${o3}</g>`,
          ),
        ),
      );
    });
    let gr = '';
    if (o.steps) {
      const g = P.knot.graph,
        L = g.E.filter(e => !e.hub && !e.ghost)
          .map(e => `M${pt(g.V[e.a])}L${pt(e.m)}L${pt(g.V[e.b])}`)
          .join(''),
        Q = T.S[1],
        c = T.S[2];
      gr = `<g class="f" style="animation-delay:${sec(tr.b - 0.4)}s" fill="none" stroke="${o.guide || '#ff7a5c'}"><g class="m" style="--o:.55;animation-duration:.6s;animation-delay:${sec(tr.a)}s"><path class="s" pathLength="1" d="${L}" stroke-width="${n2(P.cell * 0.035)}" style="animation-duration:${sec(Q.b - Q.a)}s;animation-delay:${sec(Q.a)}s"/><path class="p" style="animation-delay:${sec(c.a)}s" stroke-width="${n2(P.cell * 0.16)}" stroke-linecap="round" d="${P.knot.crossings.map(x => `M${pt(x.p)}h0`).join('')}"/></g></g>`;
    }
    if (o.steps && o.shapes && o.shapes.length) {
      const A = T.S[0],
        n = o.shapes.length,
        d = (A.b - A.a) / (1 + (n - 1) * 0.3);
      gr =
        `<g class="f" data-shape="1" style="animation-delay:${sec(tr.b - 0.4)}s" fill="none" stroke="${o.pencil || '#f3e7c9'}" stroke-width="${n2(P.cell * 0.11)}" stroke-linecap="round" stroke-linejoin="round"><g class="m" style="--o:.28;animation-duration:${sec(T.S[1].b - T.S[1].a)}s;animation-delay:${sec(T.S[1].a)}s">${o.shapes.map((q, i) => `<path class="s" pathLength="1" d="${q.pts.map((p, j) => (j ? 'L' : 'M') + pt(p)).join('')}${q.closed ? 'Z' : ''}" style="animation-duration:${sec(d)}s;animation-delay:${sec(A.a + i * 0.3 * d)}s"/>`).join('')}</g></g>` +
        gr;
    }
    const css = `<style>.s{stroke-dasharray:1 2;stroke-dashoffset:1;animation:d linear both}.p{visibility:hidden;animation:v 0s linear both}.f{animation:f .4s linear both}.m{animation:m linear both}@keyframes d{99.9%{stroke-dashoffset:0;stroke-dasharray:1 2}to{stroke-dashoffset:0;stroke-dasharray:none}}@keyframes v{to{visibility:visible}}@keyframes f{to{opacity:0}}@keyframes m{to{opacity:var(--o)}}</style>`;
    return head(F, bg, css + (defs.length ? `<defs>${defs.join('')}</defs>` : '')) + gr + body.join('') + '</svg>';
  }

  /* ---------- GIF: only what changed since the last frame is stored ---------- */
  function gif(w, h, delay) {
    const n = w * h,
      prev = new Uint16Array(n).fill(0xffff),
      cur = new Uint16Array(n),
      hist = new Float64Array(32768 * 4),
      fr = [],
      KEEP = 0x8000;
    return {
      add(px, d) {
        let x0 = w,
          y0 = h,
          x1 = -1,
          y1 = -1;
        for (let i = 0, j = 0; i < n; i++, j += 4) {
          const c = ((px[j] >> 3) << 10) | ((px[j + 1] >> 3) << 5) | (px[j + 2] >> 3);
          cur[i] = c;
          if (c != prev[i]) {
            const x = i % w,
              y = (i / w) | 0;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
            const k = c * 4;
            hist[k]++;
            hist[k + 1] += px[j];
            hist[k + 2] += px[j + 1];
            hist[k + 3] += px[j + 2];
          }
        }
        if (x1 < 0) {
          fr[fr.length - 1].d += d || delay;
          return;
        }
        const W = x1 - x0 + 1,
          H = y1 - y0 + 1,
          q = new Uint16Array(W * H);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const i = (y + y0) * w + x + x0;
            q[y * W + x] = cur[i] == prev[i] ? KEEP : cur[i];
          }
        prev.set(cur);
        fr.push({ x: x0, y: y0, W, H, q, d: d || delay });
      },
      end() {
        const used = [];
        for (let c = 0; c < 32768; c++) if (hist[c * 4]) used.push(c);
        used.sort((a, b) => hist[b * 4] - hist[a * 4]);
        const pal = used.slice(0, 255).map(c => [1, 2, 3].map(k => round(hist[c * 4 + k] / hist[c * 4]))),
          map = new Int16Array(32769).fill(-1);
        map[KEEP] = 255;
        used.forEach((c, i) => {
          if (i < 255) {
            map[c] = i;
            return;
          }
          const r = [1, 2, 3].map(k => hist[c * 4 + k] / hist[c * 4]);
          let b = 0,
            bd = Infinity;
          for (let j = 0; j < 255; j++) {
            const p = pal[j],
              d = 2 * (p[0] - r[0]) ** 2 + 4 * (p[1] - r[1]) ** 2 + 3 * (p[2] - r[2]) ** 2;
            if (d < bd) {
              bd = d;
              b = j;
            }
          }
          map[c] = b;
        });
        let buf = new Uint8Array(1 << 20),
          z = 0;
        const need = k => {
            if (z + k > buf.length) {
              const b = new Uint8Array(max(buf.length * 2, z + k));
              b.set(buf);
              buf = b;
            }
          },
          put = (...a) => {
            need(a.length);
            for (const v of a) buf[z++] = v;
          },
          u16 = v => put(v & 255, v >> 8);
        put(...[...'GIF89a'].map(c => c.charCodeAt(0)));
        u16(w);
        u16(h);
        put(0xf7, 0, 0);
        for (let i = 0; i < 256; i++) put(...(pal[i] || [0, 0, 0]));
        put(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
        for (const f of fr) {
          put(0x21, 0xf9, 4, 0x05);
          u16(min(65535, f.d));
          put(255, 0, 0x2c);
          u16(f.x);
          u16(f.y);
          u16(f.W);
          u16(f.H);
          put(0, 8);
          let len = z;
          put(0);
          let acc = 0,
            nb = 0,
            size = 9,
            next = 258;
          const T = new Int32Array(1 << 20).fill(-1);
          const byte = b => {
              if (z - len == 256) {
                buf[len] = 255;
                len = z;
                put(0);
              }
              put(b);
            },
            code = c => {
              acc |= c << nb;
              nb += size;
              while (nb >= 8) {
                byte(acc & 255);
                acc >>>= 8;
                nb -= 8;
              }
            };
          code(256);
          let p = map[f.q[0]];
          const L = [];
          for (let i = 1; i < f.q.length; i++) {
            const c = map[f.q[i]],
              k = (p << 8) | c,
              t = T[k];
            if (t >= 0) {
              p = t;
              continue;
            }
            code(p);
            if (next < 4096) {
              T[k] = next++;
              L.push(k);
              if (next - 1 == 1 << size && size < 12) size++;
            } else {
              code(256);
              for (const x of L) T[x] = -1;
              L.length = 0;
              size = 9;
              next = 258;
            }
            p = c;
          }
          code(p);
          code(257);
          if (nb > 0) byte(acc & 255);
          buf[len] = z - len - 1;
          put(0);
        }
        put(0x3b);
        return buf.slice(0, z);
      },
    };
  }
  Object.assign(K, {
    under,
    veiled,
    shade,
    cast,
    press,
    pressOver,
    Ink,
    thinner,
    quad,
    plan,
    stack,
    join,
    progress,
    timeline,
    paint,
    svg,
    svgAnimated,
    gif,
    Track,
    pathData: data,
  });
})(typeof globalThis != 'undefined' ? globalThis : this);
