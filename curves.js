/* Curves that are strands themselves: ropes with frieze or wheel symmetry, knots from fractions, columns and braid words, knots in space,
   splines whose log-curvature graph is a straight line, and a grammar that grows panels.
   tie() is what they share: it finds where the curves cross and decides which one passes over, by height or by strict alternation. */
(function (root) {
  'use strict';
  const K = typeof module != 'undefined' && module.exports ? require('./engine.js') : root.Knot;
  const { min, max, abs, round, floor, ceil, cos, sin, atan2, PI, sqrt, hypot, log, exp, acos, sign } = Math,
    TAU = 2 * PI,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    gcd = (a, b) => (b ? gcd(b, a % b) : abs(a));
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

  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    cut = (b, t0, t1) => {
      const two = (b, t) => {
        const a = mix(b[0], b[1], t),
          m = mix(b[1], b[2], t),
          c = mix(b[2], b[3], t),
          d = mix(a, m, t),
          e = mix(m, c, t),
          f = mix(d, e, t);
        return [
          [b[0], a, d, f],
          [f, e, c, b[3]],
        ];
      };
      if (t1 < 1) {
        b = two(b, t1)[0];
        t0 = t1 ? t0 / t1 : 0;
      }
      return t0 > 0 ? two(b, t0)[1] : b;
    };

  /* ---------- crossings.  curve: { f: t -> [x, y, z], a, b, closed, n: samples, keep: [from, to] } or { B: [cubics], z: [height of each], closed } ---------- */
  function tie(list, o = {}) {
    const c = o.cell || 40,
      L = list.map(q => {
        if (q.B) {
          const m = q.B.length;
          return {
            ...q,
            a: 0,
            b: m,
            n: m * 14,
            f: t => {
              t = q.closed ? ((t % m) + m) % m : clamp(t, 0, m);
              const i = min(m - 1, floor(t)),
                p = at3(q.B[i], t - i);
              p.push(q.z ? q.z[i] : 0);
              return p;
            },
          };
        }
        return q;
      });
    const S = L.map(q => {
      const n = q.n,
        d = (q.b - q.a) / n,
        off = q.closed ? 0.3819 * d : 0,
        T = Array.from(
          { length: n + 1 },
          (_, i) => q.a + off + (i + (i && i < n ? 0.41 * ((i * 0.6180339887) % 1) : 0)) * d,
        ),
        P = T.map(q.f);
      if (q.closed) P[n] = P[0];
      return { T, P, n, d };
    }); // uneven steps: a symmetric curve must not meet itself exactly at two sample points
    let len = 0,
      cnt = 0;
    for (const s of S)
      for (let i = 0; i < s.n; i++) {
        len += hypot(s.P[i + 1][0] - s.P[i][0], s.P[i + 1][1] - s.P[i][1]);
        cnt++;
      }
    const g = max(1e-9, (1.7 * len) / cnt),
      H = new Map(),
      side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0,
      X = [];
    S.forEach((s, i) => {
      for (let a = 0; a < s.n; a++) {
        const p = s.P[a],
          q = s.P[a + 1],
          x0 = floor(min(p[0], q[0]) / g),
          x1 = floor(max(p[0], q[0]) / g),
          y0 = floor(min(p[1], q[1]) / g),
          y1 = floor(max(p[1], q[1]) / g),
          seen = new Set();
        for (let x = x0; x <= x1; x++)
          for (let y = y0; y <= y1; y++) {
            const k = x * 1000003 + y,
              l = H.get(k);
            if (l)
              for (let z = 0; z < l.length; z += 2) {
                const j = l[z],
                  b = l[z + 1],
                  id = j * 1e6 + b;
                if (seen.has(id)) continue;
                seen.add(id);
                if (i == j && (abs(a - b) < 2 || (L[i].closed && abs(a - b) > s.n - 2))) continue;
                const u = S[j].P[b],
                  v = S[j].P[b + 1];
                if (side(p, q, u) == side(p, q, v) || side(u, v, p) == side(u, v, q)) continue;
                meet(i, a, j, b);
              }
            l ? l.push(i, a) : H.set(k, [i, a]);
          }
      }
    });
    function meet(i, a, j, b) {
      // the exact place, starting from two short segments that cross
      const A = L[i],
        B = L[j],
        p = S[i].P[a],
        q = S[i].P[a + 1],
        u = S[j].P[b],
        v = S[j].P[b + 1],
        rx = q[0] - p[0],
        ry = q[1] - p[1],
        sx = v[0] - u[0],
        sy = v[1] - u[1],
        w = rx * sy - ry * sx || 1e-12;
      let t = S[i].T[a] + ((S[i].T[a + 1] - S[i].T[a]) * ((u[0] - p[0]) * sy - (u[1] - p[1]) * sx)) / w,
        r = S[j].T[b] + ((S[j].T[b + 1] - S[j].T[b]) * ((u[0] - p[0]) * ry - (u[1] - p[1]) * rx)) / w;
      const t0 = t,
        r0 = r,
        D = (Q, x, d) => {
          const h = d * 1e-3,
            a = Q.f(x - h),
            b = Q.f(x + h);
          return [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h)];
        };
      let e,
        f,
        near = Infinity,
        tb = t,
        rb = r;
      for (let z = 0; z < 9; z++) {
        const m = A.f(t),
          n = B.f(r),
          x = n[0] - m[0],
          y = n[1] - m[1],
          h = hypot(x, y);
        if (h < near) {
          near = h;
          tb = t;
          rb = r;
        }
        e = D(A, t, S[i].d);
        f = D(B, r, S[j].d);
        const k = e[0] * f[1] - e[1] * f[0];
        if (h < 1e-10 * c || abs(k) < 1e-14) break;
        t += (x * f[1] - y * f[0]) / k;
        r += (x * e[1] - y * e[0]) / k;
        if (abs(t - t0) > 1.5 * S[i].d || abs(r - r0) > 1.5 * S[j].d) break;
      }
      if (X.some(x => x.i == i && x.j == j && abs(x.t - tb) < S[i].d * 0.02 && abs(x.u - rb) < S[j].d * 0.02)) {
        tb = t0;
        rb = r0;
      }
      t = tb;
      r = rb; // two crossings close together must not fall onto the same place
      const m = A.f(t),
        n = B.f(r);
      e = D(A, t, S[i].d);
      f = D(B, r, S[j].d);
      X.push({
        i,
        t,
        j,
        u: r,
        p: [m[0], m[1]],
        up: (m[2] || 0) > (n[2] || 0),
        sin: clamp(abs(e[0] * f[1] - e[1] * f[0]) / (hypot(...e) * hypot(...f) || 1), 0.05, 1),
      });
    }
    let lens = Infinity;
    graze();
    const V = L.map(() => []);
    X.forEach((x, k) => {
      V[x.i].push({ x: k, t: x.t, first: true });
      V[x.j].push({ x: k, t: x.u, first: false });
    });
    V.forEach(v =>
      v
        .sort((a, b) => a.t - b.t)
        .forEach((p, j) => {
          p.j = j;
          const x = X[p.x];
          p.first ? (x.a = p) : (x.b = p);
        }),
    );
    function graze() {
      // two strands that only just touch cross twice within a hair's breadth: count that as no crossing at all
      for (let round_ = 0; round_ < 30; round_++) {
        const W = L.map(() => []);
        X.forEach((x, k) => {
          W[x.i].push([x.t, k]);
          W[x.j].push([x.u, k]);
        });
        W.forEach(w => w.sort((a, b) => a[0] - b[0]));
        const pairs = new Map(),
          gone = new Set();
        W.forEach((w, i) =>
          w.forEach(([t, k], z) => {
            const m = w[(z + 1) % w.length];
            if (w.length < 2 || (!L[i].closed && z == w.length - 1) || m[1] == k) return;
            const span = L[i].b - L[i].a,
              dt = (((m[0] - t) % span) + span) % span,
              key = min(k, m[1]) + '|' + max(k, m[1]);
            if (pairs.has(key)) {
              const [i0, t0, d0, k0] = pairs.get(key);
              if (gone.has(k) || gone.has(m[1])) return;
              const N = 16,
                A = [],
                Q = [];
              for (let v = 0; v <= N; v++) {
                A.push(L[i].f(t + (dt * v) / N));
                Q.push(L[i0].f(t0 + (d0 * v) / N));
              }
              if (k0 == k) Q.reverse();
              let area = 0,
                len = 0;
              const P = [...A, ...Q];
              for (let v = 0; v < P.length; v++) {
                const a = P[v],
                  b = P[(v + 1) % P.length];
                area += a[0] * b[1] - a[1] * b[0];
                len += hypot(b[0] - a[0], b[1] - a[1]);
              }
              const tall = (1.5 * abs(area)) / 2 / (len / 2 || 1) / c;
              lens = min(lens, tall);
              if (tall < 0.03) {
                gone.add(k);
                gone.add(m[1]);
              }
            } else pairs.set(key, [i, t, dt, k]);
          }),
        );
        if (!gone.size) break;
        const left = X.filter((_, k) => !gone.has(k));
        X.length = 0;
        X.push(...left);
      }
    }
    const held = (i, t) => {
      const k = L[i].keep;
      return !k || (t >= k[0] && t <= k[1]);
    };
    for (const x of X) x.ok = held(x.i, x.t) && held(x.j, x.u);
    let clash = 0;
    if (o.depth)
      for (const x of X) {
        x.a.over = x.up;
        x.b.over = !x.up;
      }
    else {
      const ph = L.map(() => null),
        N = L.map(() => []);
      X.forEach(x => {
        if (!x.ok) return;
        const d = 1 ^ (x.a.j & 1) ^ (x.b.j & 1);
        if (x.i == x.j) {
          if (d) clash++;
        } else {
          N[x.i].push([x.j, d]);
          N[x.j].push([x.i, d]);
        }
      });
      const teams = [];
      L.forEach((_, s) => {
        if (ph[s] != null) return;
        ph[s] = 0;
        const Q = [s],
          team = [s];
        teams.push(team);
        while (Q.length) {
          const i = Q.pop();
          for (const [j, d] of N[i]) {
            if (ph[j] == null) {
              ph[j] = ph[i] ^ d;
              Q.push(j);
              team.push(j);
            } else if ((ph[j] ^ ph[i]) != d) clash++;
          }
        }
      });
      for (const team of teams) {
        let best = null,
          top = -1;
        for (const i of team)
          V[i].forEach((p, j, v) => {
            const x = X[p.x];
            if (!x.ok) return;
            const span = L[i].b - L[i].a,
              q = v[(j - 1 + v.length) % v.length],
              g = v.length > 1 ? (((p.t - q.t) % span) + span) % span : span,
              dt = min(0.2 * g, 3 * S[i].d),
              a = L[i].f(p.t - dt),
              e = hypot(a[0] - x.p[0], a[1] - x.p[1]),
              z = x.sin ** 2 * min(e, 0.1 * c);
            if (z > top) {
              top = z;
              best = [i, p, x, a, e, dt];
            }
          }); // two colours: the outside is white, and a strand is on top where the region on its left is black
        if (!best) continue;
        const [i, p, x, start, distance, dt] = best;
        // A fast wheel can pass another arm in three sample steps. Stay
        // local unless the crossing is too shallow for the 0.3 lateral offset.
        const shorten = o.probe && distance > o.probe && x.sin >= 0.35,
          a = shorten ? L[i].f(p.t - dt * (o.probe / distance)) : start,
          e = hypot(a[0] - x.p[0], a[1] - x.p[1]),
          u = (x.p[0] - a[0]) / (e || 1),
          v = (x.p[1] - a[1]) / (e || 1),
          px = a[0] + v * e * 0.3,
          py = a[1] - u * e * 0.3;
        let black = false;
        S.forEach(s => {
          for (let k = 0; k < s.n; k++) {
            const m = s.P[k],
              n = s.P[k + 1];
            if (m[0] > px != n[0] > px && py > ((n[1] - m[1]) * (px - m[0])) / (n[0] - m[0]) + m[1]) black = !black;
          }
        });
        if ((((p.j & 1) ^ ph[i]) == 0) != black) for (const j of team) ph[j] ^= 1;
      }
      V.forEach((v, i) => v.forEach(p => (p.over = ((p.j & 1) ^ ph[i]) == (o.flip ? 1 : 0))));
      // where three strands all but meet, their order can come out wrong: a crossing still has one strand on top
      for (const x of X) x.b.over = !x.a.over;
    }
    const id = new Map(),
      crossings = [];
    X.forEach((x, k) => {
      if (x.ok) {
        id.set(k, crossings.length);
        crossings.push({ p: x.p, e: -1, sin: x.sin });
      }
    });
    const strands = L.map((q, i) => {
      // as cubics that have a joint at every crossing
      const s = S[i],
        from = q.keep ? q.keep[0] : q.a,
        to = q.keep ? q.keep[1] : q.b,
        W = V[i].filter(p => X[p.x].ok),
        step = [],
        P = s.P;
      let acc = 1e9,
        bend = 0;
      const base = q.closed && W.length ? W[0].t : from,
        wrap = t => (q.closed ? base + ((((t - base) % (q.b - q.a)) + (q.b - q.a)) % (q.b - q.a)) : t);
      for (let k = 0; k <= s.n; k++) {
        const t = s.T[k];
        if (t < from || t > to || (q.closed && k == s.n)) continue;
        const a = P[k ? k - 1 : q.closed ? s.n - 1 : 0],
          b = P[k],
          d = P[k < s.n ? k + 1 : k];
        acc += hypot(b[0] - a[0], b[1] - a[1]);
        bend += abs(turnOf(a, b, d));
        if (acc > c * 0.8 || bend > 0.5) {
          step.push({ t: wrap(t) });
          acc = bend = 0;
        }
      }
      if (q.B) {
        step.length = 0;
        for (let k = 0; k < q.b; k++) step.push({ t: wrap(k), joint: true });
      }
      let J = [...W.map(p => ({ t: wrap(p.t), p })), ...step].sort((a, b) => a.t - b.t);
      if (!q.closed)
        J = [{ t: from }, ...J.filter(z => z.p || (z.t > from + s.d * 0.5 && z.t < to - s.d * 0.5)), { t: to }];
      else {
        if (!J.length) J = [{ t: base }];
        if (J[0].t > base + 1e-9 * (q.b - q.a)) J.unshift({ t: base });
        J.push({ t: base + (q.b - q.a), end: true });
      }
      J = J.filter((z, k) => {
        if (z.p || z.end || z.joint || !k || k == J.length - 1) return true;
        const a = J[k - 1],
          b = J[k + 1];
        return !(
          (a.p && z.t - a.t < s.d * 1.2) ||
          (b.p && b.t - z.t < s.d * 1.2) ||
          (a.p == null && z.t - a.t < s.d * 0.5)
        );
      });
      const h = s.d * 1e-3,
        dv = t => {
          const l = !q.closed && t - h < q.a ? t : t - h,
            r = !q.closed && t + h > q.b ? t : t + h,
            a = q.f(l),
            b = q.f(r);
          return [(b[0] - a[0]) / (r - l), (b[1] - a[1]) / (r - l)];
        },
        val = z => (z.p ? X[z.p.x].p : q.f(z.t)),
        bez = [],
        pts = [],
        passes = [];
      let p0 = val(J[0]),
        d0 = dv(J[0].t);
      pts.push([p0[0], p0[1]]);
      if (J[0].p) passes.push({ x: id.get(J[0].p.x), over: J[0].p.over, i: 0, b: 0 });
      for (let k = 1; k < J.length; k++) {
        const dt = J[k].t - J[k - 1].t,
          p1 = J[k].end ? val(J[0]) : val(J[k]),
          d1 = J[k].end ? dv(J[0].t) : dv(J[k].t);
        let B = [
          [p0[0], p0[1]],
          [p0[0] + (d0[0] * dt) / 3, p0[1] + (d0[1] * dt) / 3],
          [p1[0] - (d1[0] * dt) / 3, p1[1] - (d1[1] * dt) / 3],
          [p1[0], p1[1]],
        ];
        if (q.B) {
          const m = q.b,
            u = J[k - 1].t,
            i = floor(u + dt / 2),
            g = cut(q.B[((i % m) + m) % m], clamp(u - i, 0, 1), clamp(u + dt - i, 0, 1));
          if (dt < 1e-9) {
            if (J[k].p) passes.push({ x: id.get(J[k].p.x), over: J[k].p.over, i: pts.length - 1, b: bez.length });
            continue;
          }
          B = [B[0], g[1], g[2], B[3]];
        }
        bez.push(B);
        const m = clamp(ceil(hypot(p1[0] - p0[0], p1[1] - p0[1]) / (c * 0.075)), 4, 24);
        for (let z = 1; z <= m; z++) pts.push(at3(B, z / m));
        if (J[k].p) passes.push({ x: id.get(J[k].p.x), over: J[k].p.over, i: pts.length - 1, b: bez.length });
        p0 = p1;
        d0 = d1;
      }
      const cum = [0];
      for (let k = 1; k < pts.length; k++)
        cum.push(cum[k - 1] + hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      for (const p of passes) {
        p.s = cum[p.i];
        crossings[p.x][p.over ? 'over' : 'under'] = { k: i, s: p.s };
      }
      return { pts, cum, len: cum[cum.length - 1], passes, bez, open: !q.closed };
    });
    return { strands, crossings, graph: { V: [], E: [] }, clash, lens };
  }
  function turnOf(a, b, d) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      u = d[0] - b[0],
      v = d[1] - b[1];
    return x * u + y * v || x * v - y * u ? atan2(x * v - y * u, x * u + y * v) : 0;
  }

  /* ---------- ropes: x = K t / 2 pi + waves, y = waves (Farris & Rossing).  Which waves are allowed decides the symmetry ---------- */
  const FRIEZES = [
    {
      name: 'Slide',
      ropes: 1,
      has: { half: false, upright: false, mirror: false, glide: false },
      x: [1, 2, 3, 4],
      y: [1, 2, 3, 4],
      sx: 1,
      cx: 1,
      sy: 1,
      cy: 1,
    },
    {
      name: 'Half-turn',
      ropes: 1,
      has: { half: true, upright: false, mirror: false, glide: false },
      x: [1, 2, 3, 4],
      y: [1, 2, 3, 4],
      sx: 1,
      sy: 1,
    },
    {
      name: 'Long mirror',
      ropes: 2,
      has: { half: false, upright: false, mirror: true, glide: false },
      x: [1, 2, 3],
      y: [1, 2, 3],
      sx: 1,
      cx: 1,
      sy: 1,
      cy: 1,
    },
    {
      name: 'Upright mirrors',
      ropes: 1,
      has: { half: false, upright: true, mirror: false, glide: false },
      x: [1, 2, 3, 4],
      y: [1, 2, 3, 4],
      sx: 1,
      cy: 1,
    },
    {
      name: 'Both mirrors',
      ropes: 2,
      has: { half: true, upright: true, mirror: true, glide: false },
      x: [1, 2, 3],
      y: [1, 2, 3],
      sx: 1,
      cy: 1,
    },
    {
      name: 'Glide and mirrors',
      ropes: 1,
      has: { half: true, upright: true, mirror: false, glide: true },
      x: [2, 4],
      y: [1, 3],
      sx: 1,
      sy: 1,
    },
    {
      name: 'Glide',
      ropes: 1,
      has: { half: false, upright: false, mirror: false, glide: true },
      x: [2, 4],
      y: [1, 3],
      sx: 1,
      cx: 1,
      sy: 1,
      cy: 1,
    },
  ];
  const waves = (W, t) => {
    let s = 0;
    for (const [n, a, b] of W) s += a * sin(n * t) + (b ? b * cos(n * t) : 0);
    return s;
  }; // [n, sine, cosine]
  const friezePoint = q => t => [(q.K * t) / TAU + waves(q.x, t), waves(q.y, t) + (q.lift || 0)];
  function anyFrieze(type, R, tries) {
    // random waves that this symmetry allows; the roomiest of a handful wins
    // tries: stop after so many and not by the clock, so that the same R gives the same waves on every computer
    const F = FRIEZES[type],
      t0 = Date.now();
    let best = null,
      top = -1,
      spare = null;
    for (let g = 0, seen = 0; g < 1200 && seen < 9 && !(best && (tries ? g >= tries : Date.now() - t0 > 220)); g++) {
      const pick = (N, s, c, lo, hi) => {
        const l = N.slice()
          .sort(() => R() - 0.5)
          .slice(0, 2)
          .sort((a, b) => a - b);
        return l.map((n, i) => {
          const a = lo + (hi - lo) * R(),
            h = s && c ? R() * TAU : s ? 0 : PI / 2,
            z = R() < 0.5 ? -1 : 1;
          return [n, s ? +(z * a * cos(h)).toFixed(2) : 0, c ? +(z * a * sin(h)).toFixed(2) : 0];
        });
      };
      let q = {
        type,
        K: +(3.6 + 3 * R()).toFixed(2),
        x: pick(F.x, F.sx, F.cx, 0.15, 1.7),
        y: pick(F.y, F.sy, F.cy, 0.2, 1.8),
      };
      const m = min(radiusOf(q) / 0.34, 1.5);
      if (m < 0.62 || m <= top) continue;
      let v = -1; // two ropes: try them at several distances
      for (let z = F.ropes == 2 ? 3 : 1; z; z--) {
        const c = F.ropes == 2 ? { ...q, lift: +(0.25 + 1.5 * R()).toFixed(2) } : q,
          a = ropeOf({ ...c, reps: 3, bend: true, cell: 1e-6 }),
          n = a.crossings.length / 3;
        if (a.clash || n < F.ropes || n > 11) continue;
        const k = ropeOf({ ...c, reps: 3, unit: 1 });
        if (
          k.clash ||
          k.lens < 0.5 ||
          k.crossings.some(x => x.sin < 0.3) ||
          (F.ropes == 2 && !k.crossings.some(x => x.over.k != x.under.k))
        )
          continue;
        const u = min(m, roomOf(k) / 0.5, 1.25) * (0.7 + (0.3 * min(n, 6)) / 6);
        if (u > v) {
          v = u;
          q = c;
        }
      }
      if (v <= top) continue;
      const s = friezeSymmetry(q);
      if (!Object.keys(s).every(k => s[k] == F.has[k])) continue;
      spare = q;
      seen++;
      best = q;
      top = v;
    }
    return best || spare || EASY[type];
  }
  const EASY = [
    [
      4.6,
      [
        [1, 0.3, 0.5],
        [2, 0.9, 0.2],
      ],
      [
        [1, 1.1, 0.3],
        [2, 0.3, 0.6],
      ],
    ],
    [
      4.36,
      [
        [1, 1.67, 0],
        [2, 1.31, 0],
      ],
      [
        [1, -1.54, 0],
        [3, 0.33, 0],
      ],
    ],
    [
      4.89,
      [
        [1, -1.58, -0.05],
        [2, -0.35, 0.35],
      ],
      [
        [1, -0.82, 0.89],
        [2, 0.38, 0.59],
      ],
      0.8,
    ],
    [
      4.6,
      [
        [1, 1.4, 0],
        [2, 0.3, 0],
      ],
      [
        [1, 0, 1.3],
        [2, 0, 0.3],
      ],
    ],
    [
      4.6,
      [
        [1, 1.4, 0],
        [2, 0.3, 0],
      ],
      [
        [1, 0, 1.3],
        [2, 0, 0.3],
      ],
      0.8,
    ],
    [6, [[2, 1.2, 0]], [[1, 1.4, 0]]],
    [6, [[2, 1.1, 0.4]], [[1, 1.4, 0.5]]],
  ].map(([K, x, y, lift], type) => ({ type, K, x, y, ...(lift ? { lift } : {}) }));
  const radiusOf = q => {
    const f = friezePoint(q),
      n = 180;
    let r = Infinity;
    for (let i = 0; i < n; i++) {
      const t = (i * TAU) / n,
        h = 1e-3,
        a = f(t - h),
        b = f(t),
        c = f(t + h),
        x = (c[0] - a[0]) / (2 * h),
        y = (c[1] - a[1]) / (2 * h),
        u = (c[0] - 2 * b[0] + a[0]) / (h * h),
        v = (c[1] - 2 * b[1] + a[1]) / (h * h),
        s = hypot(x, y);
      r = min(r, s < 1e-6 ? 0 : s ** 3 / (abs(x * v - y * u) + 1e-9));
    }
    return r;
  }; // the sharpest bend of a rope
  function roomOf(k) {
    // how far strands keep from one another halfway between two crossings; the crowded end of the scale
    const o = [],
      P = k.strands.flatMap((s, i) => s.pts.filter((_, j) => j % 3 == 0).map((p, j) => [p, i, s.cum[j * 3]]));
    k.strands.forEach((s, i) =>
      s.passes.forEach((p, a) => {
        const q = s.passes[(a + 1) % s.passes.length];
        if (s.open && a == s.passes.length - 1) return;
        const g = (((q.s - p.s) % s.len) + s.len) % s.len || s.len,
          z = (p.s + g / 2) % s.len;
        let j = 0;
        while (j < s.cum.length - 2 && s.cum[j + 1] < z) j++;
        const m = s.pts[j];
        let d = Infinity;
        for (const [w, l, c] of P) {
          if (l == i) {
            const e = abs(c - z);
            if ((s.open ? e : min(e, s.len - e)) < g * 0.75) continue;
          }
          d = min(d, hypot(w[0] - m[0], w[1] - m[1]));
        }
        o.push(d);
      }),
    );
    o.sort((a, b) => a - b);
    return o.length ? o[floor(o.length * 0.1)] : 9;
  }
  function friezeSymmetry(q) {
    // measured on the rope itself, not read off the recipe
    const f = friezePoint(q),
      two = q.type == 2 || q.type == 4,
      n = 360,
      P = Array.from({ length: n }, (_, i) => f((i * TAU) / n)),
      size = max(...P.map(p => abs(p[1])), 1e-9),
      fits = (g, back) => {
        for (let k = 0; k < 2 * n; k++) {
          const s = (k * PI) / n;
          let ok = true,
            d = null;
          for (let i = 0; i < n && ok; i += 7) {
            const a = g(P[i]),
              b = f(((back ? -1 : 1) * i * TAU) / n + s);
            if (d == null) d = b[0] - a[0];
            if (abs(b[1] - a[1]) > 1e-6 * size || abs(b[0] - a[0] - d) > 1e-6 * q.K) ok = false;
          }
          if (ok) return s;
        }
        return null;
      };
    const other = p => [p[0], -p[1]],
      half = p => [-p[0], -p[1]],
      up = p => [-p[0], p[1]];
    const h = fits(half, true),
      u = fits(up, true),
      g = fits(other, false);
    return two
      ? { half: u != null || h != null, upright: h != null || u != null, mirror: true, glide: false }
      : {
          half: h != null,
          upright: u != null,
          mirror: g != null && (g < 1e-9 || abs(g - TAU) < 1e-9),
          glide: g != null && abs(g - PI) < 1e-6,
        };
  }
  const reachOf = q => ceil((2 * q.x.reduce((s, w) => s + hypot(w[1], w[2] || 0), 0)) / q.K) + 1;
  const crossingsPerRepeat = q => rope({ ...q, reps: 3, bend: true, cell: 1e-6 }).crossings.length / 3;
  const nudge = (q, k) => {
    const R = K.rng(k * 97 + 5),
      w = l => l.map(v => v.map((x, i) => (i && x ? x * (1 + (R() - 0.5) * 0.006 * k) : x)));
    return q.wheels
      ? { ...q, wheels: q.wheels.map(v => ({ ...v, a: v.a * (1 + (R() - 0.5) * 0.006 * k) })) }
      : { ...q, x: w(q.x), y: w(q.y) };
  };
  const steady = (make, q) => {
    let k = make(q);
    for (let i = 1; i < 6 && k.clash; i++) k = make(nudge(q, i));
    return k;
  }; // three strands through one point cannot be woven: move them apart by less than the eye can see
  const rope = q => steady(ropeOf, q),
    rosette = q => steady(rosetteOf, q);
  function ropeOf(q) {
    // q.reps repeats in a straight band, or bent round into a ring by z -> e^(iz)
    const f0 = friezePoint(q),
      n = q.reps || 5,
      two = q.type == 2 || q.type == 4,
      u = q.unit || 24,
      h = q.phase || 0,
      r = reachOf(q),
      A = (n * q.K) / TAU;
    let top = 0;
    for (let i = 0; i < 240; i++) top = max(top, abs(f0((i * TAU) / 240)[1]));
    const out = q.out || u * A * 1.15,
      cell = q.cell || 1.1 * (q.bend ? (out / A) * exp(-top / A) : u),
      lay = q.bend
        ? p => {
            const a = p[0] / A - PI / 2,
              s = exp((p[1] - top) / A) * out;
            return [s * cos(a), s * sin(a)];
          }
        : p => [u * (p[0] - (n * q.K) / 2), -u * p[1]],
      strand = m => ({
        f: t => {
          const p = f0(t + h);
          return lay([p[0], m * p[1]]);
        },
        ...(q.bend
          ? { a: 0, b: n * TAU, closed: true, n: n * 230 }
          : { a: -r * TAU, b: (n + r) * TAU, n: (n + 2 * r) * 230, keep: [0, n * TAU] }),
      });
    return Object.assign(tie(two ? [strand(1), strand(-1)] : [strand(1)], { cell, flip: q.flip }), { cell });
  }
  /* wheels on wheels: z = sum of a e^(i (m + p j) t + i f).  Every speed agrees with m modulo p, so a step of 2 pi / p in time is a turn by 2 pi m / p */
  const rosettePoint = q => t => {
    let x = 0,
      y = 0;
    for (const w of q.wheels) {
      const a = (q.m + q.p * w.j) * t + (w.f || 0) + (w.spin || 0) * (q.phase || 0);
      x += w.a * cos(a);
      y += w.a * sin(a);
    }
    return [x, y];
  };
  function rosetteOf(q) {
    const f = rosettePoint(q),
      sp = q.wheels.filter(w => w.a).map(w => q.m + q.p * w.j),
      g = sp.reduce(gcd, 0) || 1,
      T = TAU / g,
      n = clamp(ceil((90 * max(...sp.map(abs))) / g), 240, 6000);
    let r = 1e-9;
    for (let i = 0; i < 900; i++) r = max(r, hypot(...f((i * T) / 900)));
    const s = q.size ? q.size / r : 1;
    return tie(
      [
        {
          f: t => {
            const p = f(t);
            return [s * p[0], -s * p[1]];
          },
          a: 0,
          b: T,
          closed: true,
          n,
        },
      ],
      { cell: q.cell || (q.size || 300) * 0.13, probe: s * r * 0.01, flip: q.flip },
    );
  }

  /* ---------- strings on tracks: levels at every column, joined by smooth cubics ---------- */
  const slopes = (l, closed) =>
    l.map((v, i) => {
      const n = l.length;
      if (closed) return (l[(i + 1) % n] - l[(i - 1 + n) % n]) / 2;
      return i == 0 || i == n - 1 ? 0 : (l[i + 1] - l[i - 1]) / 2;
    });
  const bump = (p, q, a, b) => [p, [p[0] + a[0] / 3, p[1] + a[1] / 3], [q[0] - b[0] / 3, q[1] - b[1] / 3], q];
  const KAPPA = 0.5522847498;
  function capOf(x, y0, y1, dir, rx) {
    // half an ellipse from (x, y0) to (x, y1), bulging towards dir
    const ry = (y1 - y0) / 2,
      r = dir * (rx || abs(ry)),
      my = (y0 + y1) / 2;
    return [
      [
        [x, y0],
        [x + r * KAPPA, y0],
        [x + r, my - ry * KAPPA],
        [x + r, my],
      ],
      [
        [x + r, my],
        [x + r, my + ry * KAPPA],
        [x + r * KAPPA, y1],
        [x, y1],
      ],
    ];
  }
  const flipB = B =>
    B.slice()
      .reverse()
      .map(b => [b[3], b[2], b[1], b[0]]);
  function follow(paths, ends) {
    // paths: cubics and heights from start to finish; ends: which path end is joined to which, and by what
    const used = new Set(),
      out = [];
    for (let s = 0; s < paths.length; s++) {
      if (used.has(s)) continue;
      const B = [],
        z = [];
      let i = s,
        fwd = true;
      for (;;) {
        used.add(i);
        const p = paths[i];
        B.push(...(fwd ? p.B : flipB(p.B)));
        z.push(...(fwd ? p.z : p.z.slice().reverse()));
        const e = ends.get(i + (fwd ? ':1' : ':0'));
        B.push(...e.B);
        z.push(...e.B.map(() => 0));
        i = e.to;
        fwd = !e.end;
        if (i == s) break;
      }
      out.push({ B, z, closed: true });
    }
    return out;
  }
  function rational(a, o = {}) {
    // Conway's C(a1 a2 ... an) on four strings: twists of the middle pair and of the top pair take turns
    const c = o.cell || 40,
      N = a.reduce((s, x) => s + abs(x), 0),
      wx = c * 1.12,
      x0 = (-N * wx) / 2,
      y = l => (l - 1.5) * c,
      lev = [[0], [1], [2], [3]],
      hgt = [[], [], [], []];
    let at = [0, 1, 2, 3]; // at[level] = string
    a.forEach((v, i) => {
      const u = i % 2 ? 0 : 1;
      for (let k = 0; k < abs(v); k++) {
        const p = at[u],
          q = at[u + 1],
          down = (i % 2 == 0) == v > 0;
        at[u] = q;
        at[u + 1] = p;
        for (let s = 0; s < 4; s++) {
          const l = at.indexOf(s);
          lev[s].push(l);
          hgt[s].push(s == p ? (down ? 1 : -1) : s == q ? (down ? -1 : 1) : 0);
        }
      }
    });
    const paths = lev.map((l, s) => {
      const m = slopes(l);
      return {
        B: N
          ? hgt[s].map((_, k) =>
              bump([x0 + k * wx, y(l[k])], [x0 + (k + 1) * wx, y(l[k + 1])], [wx, m[k] * c], [wx, m[k + 1] * c]),
            )
          : [],
        z: hgt[s],
      };
    });
    const ends = new Map(),
      join = (s, t, end, B) => {
        ends.set(s + ':' + end, { to: t, end, B });
        ends.set(t + ':' + end, { to: s, end, B: flipB(B) });
      },
      xe = x0 + N * wx;
    join(0, 1, 0, capOf(x0, y(0), y(1), -1));
    join(2, 3, 0, capOf(x0, y(2), y(3), -1));
    if (a.length % 2) {
      join(at[0], at[1], 1, capOf(xe, y(0), y(1), 1));
      join(at[2], at[3], 1, capOf(xe, y(2), y(3), 1));
    } else {
      join(at[1], at[2], 1, capOf(xe, y(1), y(2), 1));
      join(at[0], at[3], 1, capOf(xe, y(0), y(3), 1, c * 1.35));
    }
    return Object.assign(tie(follow(paths, ends), { cell: c, depth: true }), { cell: c });
  }
  function pretzel(a, o = {}) {
    // columns of twists side by side, neighbours joined at the top and at the bottom
    const c = o.cell || 40,
      n = a.length,
      h = c * 1.12,
      H = max(1, ...a.map(abs)) * h,
      paths = [],
      ends = new Map(),
      X = j => (j - (2 * n - 1) / 2) * c,
      last = [];
    a.forEach((v, i) => {
      const m = abs(v),
        y0 = (-m * h) / 2,
        pad = (H - m * h) / 2,
        lev = [[0], [1]],
        z = [[], []];
      let at = [0, 1];
      for (let k = 0; k < m; k++) {
        const [p, q] = at,
          r = v > 0;
        at = [q, p];
        for (const s of [0, 1]) {
          lev[s].push(at.indexOf(s));
          z[s].push(s == p ? (r ? 1 : -1) : r ? -1 : 1);
        }
      }
      for (const s of [0, 1]) {
        const l = lev[s],
          q = slopes(l),
          B = [],
          Z = [];
        const x = v => X(2 * i + v),
          straight = (u, w, p) => {
            B.push([
              [x(p), u],
              [x(p), u + (w - u) / 3],
              [x(p), w - (w - u) / 3],
              [x(p), w],
            ]);
            Z.push(0);
          };
        if (pad > 1 || !m) straight(-H / 2, y0, l[0]);
        for (let k = 0; k < m; k++) {
          B.push(bump([x(l[k]), y0 + k * h], [x(l[k + 1]), y0 + (k + 1) * h], [q[k] * c, h], [q[k + 1] * c, h]));
          Z.push(z[s][k]);
        }
        if (pad > 1) straight(-y0, H / 2, l[m]);
        paths.push({ B, z: Z });
      }
      last.push(at);
    });
    const turned = (x0, x1, y, d) => {
        const r = (x1 - x0) / 2,
          m = (x0 + x1) / 2,
          e = d * r;
        return [
          [
            [x0, y],
            [x0, y + e * KAPPA],
            [m - r * KAPPA, y + e],
            [m, y + e],
          ],
          [
            [m, y + e],
            [m + r * KAPPA, y + e],
            [x1, y + e * KAPPA],
            [x1, y],
          ],
        ];
      },
      wide = (x0, x1, y, d) => {
        const r = c * 1.45,
          e = d * r;
        return [
          [
            [x0, y],
            [x0, y + e * KAPPA],
            [x0 + r - r * KAPPA, y + e],
            [x0 + r, y + e],
          ],
          [
            [x0 + r, y + e],
            [x0 + r + (x1 - x0 - 2 * r) / 3, y + e],
            [x1 - r - (x1 - x0 - 2 * r) / 3, y + e],
            [x1 - r, y + e],
          ],
          [
            [x1 - r, y + e],
            [x1 - r + r * KAPPA, y + e],
            [x1, y + e * KAPPA],
            [x1, y],
          ],
        ];
      };
    const join = (s, t, end, B) => {
      ends.set(s + ':' + end, { to: t, end, B });
      ends.set(t + ':' + end, { to: s, end, B: flipB(B) });
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        w = j ? turned : null;
      if (j) {
        join(2 * i + 1, 2 * j, 0, w(X(2 * i + 1), X(2 * j), -H / 2, -1));
        join(2 * i + last[i][1], 2 * j + last[j][0], 1, w(X(2 * i + 1), X(2 * j), H / 2, 1));
      } else {
        join(0, 2 * i + 1, 0, wide(X(0), X(2 * i + 1), -H / 2, -1));
        join(last[0][0], 2 * i + last[i][1], 1, wide(X(0), X(2 * i + 1), H / 2, 1));
      }
    }
    return Object.assign(tie(follow(paths, ends), { cell: c, depth: true }), { cell: c });
  }
  const word = s => (String(s).match(/-?\d+/g) || []).map(Number).filter(x => x);
  function braid(w, o = {}) {
    // a braid word closed round a middle point: string i crosses string i + 1 for every letter i
    const n = max(2, ...w.map(x => abs(x) + 1), o.strings || 0),
      slot = Array(n).fill(0),
      at = [];
    let S = 0;
    for (const x of w) {
      const i = abs(x) - 1,
        k = max(slot[i], slot[i + 1]);
      at.push(k);
      slot[i] = slot[i + 1] = k + 1;
      S = max(S, k + 1);
    }
    S = max(S, 3);
    const out = o.out || 280,
      c = o.cell || clamp(min(out / (n + 0.9), (out * TAU * 0.62) / S), 8, 90),
      r0 = out - (n - 1) * c,
      lev = Array.from({ length: n }, (_, s) => [s]),
      hgt = Array.from({ length: n }, () => []);
    let P = Array.from({ length: n }, (_, i) => i);
    for (let k = 0; k < S; k++) {
      const h = {};
      w.forEach((x, i) => {
        if (at[i] != k) return;
        const u = abs(x) - 1,
          p = P[u],
          q = P[u + 1];
        P[u] = q;
        P[u + 1] = p;
        h[p] = x > 0 ? 1 : -1;
        h[q] = -h[p];
      });
      for (let s = 0; s < n; s++) {
        lev[s].push(P.indexOf(s));
        hgt[s].push(h[s] || 0);
      }
    }
    const seen = new Set(),
      L = [];
    for (let s = 0; s < n; s++) {
      if (seen.has(s)) continue;
      const l = [],
        z = [];
      let i = s;
      do {
        seen.add(i);
        l.push(...lev[i].slice(0, S));
        z.push(...hgt[i]);
        i = lev[i][S];
      } while (i != s);
      const m = slopes(l, true),
        M = l.length;
      L.push({
        f: t => {
          t = ((t % M) + M) % M;
          const k = min(M - 1, floor(t)),
            u = t - k,
            a = l[k],
            b = l[(k + 1) % M],
            p = m[k],
            q = m[(k + 1) % M],
            u2 = u * u,
            u3 = u2 * u,
            r = r0 + c * ((2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * p + (3 * u2 - 2 * u3) * b + (u3 - u2) * q),
            h = (t * TAU) / S - PI / 2;
          return [r * cos(h), r * sin(h), z[k]];
        },
        a: 0,
        b: M,
        closed: true,
        n: max(120, M * 26),
      });
    }
    return Object.assign(tie(L, { cell: c, depth: true }), { cell: c, strings: n });
  }

  /* ---------- numbers read off a diagram ---------- */
  function determinant(k) {
    // colour the arcs: at every crossing twice the upper arc = the sum of the two lower ones; the determinant counts how rigid that is
    const n = k.crossings.length;
    if (!n) return k.strands.length == 1 ? 1n : 0n;
    const M = Array.from({ length: n }, () => new Array(n).fill(0n));
    let arc = 0;
    for (const s of k.strands) {
      const P = s.passes,
        u = P.findIndex(p => !p.over);
      if (u < 0) return k.strands.length == 1 ? 1n : 0n;
      const first = arc;
      let cur = arc++;
      for (let i = 0; i < P.length; i++) {
        const p = P[(u + i) % P.length];
        if (p.over) M[p.x][cur] += 2n;
        else {
          if (i) {
            M[p.x][cur] -= 1n;
            cur = arc++;
          }
          M[p.x][cur] -= 1n;
        }
      }
      const p = P[u];
      M[p.x][cur] -= 1n;
      if (cur == first && false) return 0n;
    }
    let N = n - 1,
      prev = 1n,
      sg = 1n;
    const A = M.slice(0, N).map(r => r.slice(0, N));
    for (let i = 0; i < N; i++) {
      let p = i;
      while (p < N && A[p][i] == 0n) p++;
      if (p == N) return 0n;
      if (p != i) {
        [A[p], A[i]] = [A[i], A[p]];
        sg = -sg;
      }
      for (let r = i + 1; r < N; r++) {
        for (let q = i + 1; q < N; q++) A[r][q] = (A[r][q] * A[i][i] - A[r][i] * A[i][q]) / prev;
        A[r][i] = 0n;
      }
      prev = A[i][i];
    }
    const d = N ? sg * A[N - 1][N - 1] : 1n;
    return d < 0n ? -d : d;
  }
  function colouring(k) {
    // a number for every arc, counted modulo the smallest prime n that allows more than one number: { n, arcs: [{ k, a, b, v }], over: [of each crossing], low: [[two of each crossing]] }
    let d = determinant(k);
    if (d < 2n) return null;
    let n = 2;
    while (d % BigInt(n)) if (++n > 2e4) return null;
    const arcs = [],
      at = k.crossings.map(() => ({ up: -1, low: [] })); // an arc runs from one underpass to the next
    k.strands.forEach((s, i) => {
      const P = s.passes,
        u = P.findIndex(p => !p.over);
      if (u < 0) {
        P.forEach(p => (at[p.x].up = arcs.length));
        arcs.push({ k: i, a: 0, b: s.len });
        return;
      }
      const first = arcs.length;
      let cur = first;
      for (let j = 0; j < P.length; j++) {
        const p = P[(u + j) % P.length];
        if (p.over) {
          at[p.x].up = cur;
          continue;
        }
        if (j) {
          arcs[cur].b = p.s;
          at[p.x].low.push(cur);
          cur++;
        }
        arcs[cur] = { k: i, a: p.s, b: 0 };
        at[p.x].low.push(cur);
      }
      arcs[cur].b = P[u].s;
      at[P[u].x].low.push(cur);
    });
    const m = arcs.length,
      inv = a => {
        let [r, s, x, y] = [n, ((a % n) + n) % n, 0, 1];
        while (s) {
          const q = floor(r / s);
          [r, s, x, y] = [s, r - q * s, y, x - q * y];
        }
        return ((x % n) + n) % n;
      },
      M = at.map(c => {
        const r = new Array(m).fill(0);
        r[c.up] += 2;
        for (const l of c.low) r[l] -= 1;
        return r.map(v => ((v % n) + n) % n);
      }),
      piv = [];
    let r = 0;
    for (let j = m - 1; j >= 0 && r < M.length; j--) {
      const p = M.findIndex((w, i) => i >= r && w[j]);
      if (p < 0) continue;
      [M[p], M[r]] = [M[r], M[p]];
      const q = inv(M[r][j]);
      M[r] = M[r].map(v => (v * q) % n);
      M.forEach((w, i) => {
        if (i != r && w[j]) {
          const f = w[j];
          M[i] = w.map((v, z) => (((v - f * M[r][z]) % n) + n) % n);
        }
      });
      piv.push(j);
      r++;
    }
    const free = arcs.map((_, i) => i).filter(i => !piv.includes(i));
    if (free.length < 2) return null;
    const v = new Array(m).fill(0);
    v[free[1]] = 1;
    piv.forEach((j, i) => (v[j] = (n - M[i][free[1]]) % n));
    arcs.forEach((a, i) => (a.v = v[i]));
    return { n, arcs, over: at.map(c => v[c.up]), low: at.map(c => c.low.map(l => v[l])) };
  }
  const B = BigInt,
    mod = (a, m) => ((a % m) + m) % m;
  function fraction(a) {
    let n = B(a[a.length - 1] || 0),
      d = 1n;
    for (let i = a.length - 2; i >= 0; i--) [n, d] = [B(a[i]) * n + d, n];
    if (n < 0n) {
      n = -n;
      d = -d;
    }
    return [n, n > 1n ? mod(d, n) : n == 1n ? 0n : 1n];
  } // a1 + 1 / (a2 + 1 / ...) as p / q with 0 <= q < p
  function expand(p, q) {
    p = B(p);
    q = B(q);
    if (p < 0n) p = -p;
    const o = [];
    if (p > 1n) q = mod(q, p);
    if (!q) return [Number(p)];
    while (q) {
      o.push(Number(p / q));
      [p, q] = [q, p % q];
    }
    if (o.length > 1 && o[o.length - 1] == 1) {
      o.pop();
      o[o.length - 1]++;
    }
    return o;
  } // and back: p / q as a list with a last entry above 1
  const crossingNumber = a => {
    const [p, q] = fraction(a);
    return p < 2n ? 0 : expand(p, q).reduce((s, x) => s + x, 0);
  };
  const TABLE =
    '3 3_1;2 2 4_1;5 5_1;3 2 5_2;4 2 6_1;3 1 2 6_2;2 1 1 2 6_3;7 7_1;5 2 7_2;4 3 7_3;3 1 3 7_4;3 2 2 7_5;2 2 1 2 7_6;2 1 1 1 2 7_7;6 2 8_1;5 1 2 8_2;4 4 8_3;4 1 3 8_4;3 3 2 8_6;4 1 1 2 8_7;2 3 1 2 8_8;3 1 1 3 8_9;3 2 1 2 8_11;2 2 2 2 8_12;3 1 1 1 2 8_13;2 2 1 1 2 8_14;2 2^2_1;4 4^2_1;2 1 2 5^2_1;6 6^2_1;3 3 6^2_2;2 2 2 6^2_3;4 1 2 7^2_1;3 1 1 2 7^2_2;2 3 2 7^2_3'
      .split(';')
      .map(s => {
        const l = s.split(' ');
        return [fraction(l.slice(0, -1).map(Number)), l[l.length - 1]];
      });
  const sameLink = ([p, q], [r, s]) => p == r && [s, r - s].some(t => mod(q - t, p) == 0n || mod(q * t - 1n, p) == 0n);
  function nameOf(a) {
    const f = Array.isArray(a) && typeof a[0] != 'bigint' ? fraction(a) : a;
    if (f[0] == 0n) return 'two loose rings';
    if (f[0] == 1n) return 'a loose ring';
    const h = TABLE.find(([t]) => sameLink(f, t));
    return h ? h[1] : '';
  }

  /* ---------- knots in space ---------- */
  const closedPts = (f, n) => ({ pts: Array.from({ length: n }, (_, i) => f((i * TAU) / n)), closed: true });
  function torusKnot(p, q, o = {}) {
    const g = gcd(p, q) || 1,
      P = p / g,
      Q = q / g,
      r = o.r || 0.3,
      R = o.R || 0.66;
    return Array.from({ length: g }, (_, j) =>
      closedPts(
        t => {
          const a = P * t,
            b = Q * t + (j * TAU) / p,
            d = R + r * cos(b);
          return [d * cos(a), d * sin(a), r * sin(b)];
        },
        max(160, 54 * max(P, Q)),
      ),
    );
  } // p times the long way round, q times the short way
  const lissajous = ([a, b, c], [u, v, w], o = {}) => [
    closedPts(t => [0.92 * cos(a * t + u), 0.74 * cos(b * t + v), 0.4 * cos(c * t + w)], max(240, 64 * max(a, b, c))),
  ];
  const cheb = (n, x) =>
    abs(x) <= 1 ? cos(n * acos(x)) : (x < 0 && n % 2 ? -1 : 1) * Math.cosh(n * Math.acosh(abs(x)));
  function chebyshev(a, b, c, h = 0, o = {}) {
    // x = T_a(t), y = T_b(t), z = T_c(t + h), closed by a loop that stays outside
    const X = 0.74,
      Y = 0.6,
      Z = 0.34,
      N = 60 * max(a, b),
      top = max(1, abs(cheb(c, 1 + h)), abs(cheb(c, -1 + h))),
      P = Array.from({ length: N + 1 }, (_, i) => {
        const t = -cos((PI * i) / N);
        return [X * cheb(a, t), Y * cheb(b, t), (Z * cheb(c, clamp(t + h, -1.2, 1.2))) / (h ? 1 : top)];
      }),
      A = P[0],
      E = P[N],
      odd = a % 2 && b % 2,
      sx = sign(E[0]),
      sy = sign(E[1]);
    const un = (p, q) => {
        const x = p[0] - q[0],
          y = p[1] - q[1],
          l = hypot(x, y) || 1;
        return [x / l, y / l];
      },
      e = un(E, P[N - 3]),
      d = un(A, P[3]),
      go = (p, u, l) => [p[0] + u[0] * l, p[1] + u[1] * l];
    let Bz;
    if (odd) {
      const q = [-sx * 0.12, sy * (Y + 0.5)],
        w = [-sx * (X + 0.42), sy * 0.1],
        k = 0.42;
      Bz = [
        [E, go(E, e, k), [q[0] + sx * 0.6, q[1]], q],
        [q, [q[0] - sx * 0.57, q[1]], [w[0], w[1] + sy * 0.54], w],
        [w, [w[0], w[1] - sy * 0.46], go(A, d, k), A],
      ];
    } else {
      const l = sx == sign(A[0]) ? 0.62 : 0.72;
      Bz = [[E, go(E, e, l), go(A, d, l), A]];
    }
    const M = 40 * Bz.length,
      arc = Array.from({ length: M - 1 }, (_, i) => {
        const t = ((i + 1) / M) * Bz.length,
          k = min(Bz.length - 1, floor(t)),
          p = at3(Bz[k], t - k),
          u = (i + 1) / M;
        return [p[0], p[1], E[2] * (1 - u) + A[2] * u];
      });
    return [{ pts: [...P, ...arc], closed: true, inner: P.length }];
  }
  function cable(s, m, k, r = 0.08) {
    // m strands laid round a knot, turning k / m times on the way
    const P = s.pts,
      n = P.length,
      sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      un = v => {
        const l = hypot(...v) || 1;
        return v.map(x => x / l);
      },
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      T = P.map((_, i) => un(sub(P[(i + 1) % n], P[(i - 1 + n) % n]))),
      C = [0];
    for (let i = 0; i < n; i++) C.push(C[i] + hypot(...sub(P[(i + 1) % n], P[i])));
    let U = un(cr(T[0], abs(T[0][2]) < 0.8 ? [0, 0, 1] : [1, 0, 0]));
    const F = [U];
    for (let i = 1; i <= n; i++) {
      const t = T[i % n];
      U = un(
        sub(
          U,
          t.map(x => x * dot(U, t)),
        ),
      );
      F.push(U);
    }
    const V0 = cr(T[0], F[0]),
      hol = atan2(dot(F[n], V0), dot(F[n], F[0])),
      g = gcd(m, k) || 1,
      out = [];
    for (let j = 0; j < g; j++) {
      const pts = [];
      for (let z = 0; z < m / g; z++)
        for (let i = 0; i < n; i++) {
          const t = z + C[i] / C[n],
            a = TAU * (j / m + (t * k) / m) - (hol * C[i]) / C[n],
            W = cr(T[i], F[i]),
            x = r * cos(a),
            y = r * sin(a);
          pts.push([0, 1, 2].map(q => P[i][q] + x * F[i][q] + y * W[q]));
        }
      out.push({ pts, closed: true });
    }
    return out;
  }
  function clearance(L) {
    // how close two different stretches of string come: places on the same strand count once the way round is much longer than the gap
    const P = [],
      len = [];
    L.forEach((s, k) => {
      const n = s.pts.length,
        st = max(1, floor((n * L.length) / 900));
      let c = 0;
      for (let i = 0; i < n; i++) {
        const p = s.pts[i],
          q = s.pts[(i + 1) % n];
        if (i % st == 0) P.push([p[0], p[1], p[2], k, c]);
        if (i < n - 1 || s.closed) c += hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      }
      len.push(s.closed ? c : Infinity);
    });
    let best = Infinity;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j],
          x = a[0] - b[0],
          y = a[1] - b[1],
          z = a[2] - b[2],
          d2 = x * x + y * y + z * z;
        if (d2 >= best) continue;
        if (a[3] == b[3]) {
          const w = abs(a[4] - b[4]),
            way = min(w, len[a[3]] - w);
          if (way * way < 6.8 * d2) continue;
        }
        best = d2;
      }
    }
    return sqrt(best);
  }
  function shadow(L, o = {}) {
    // the flat picture of a knot in space, seen from above (or turned by the matrix o.M)
    const s = o.scale || 300,
      M = o.M,
      see = M ? p => [0, 1, 2].map(i => M[i][0] * p[0] + M[i][1] * p[1] + M[i][2] * p[2]) : p => p;
    return tie(
      L.map(q => {
        const n = q.pts.length,
          P = q.pts.map(see),
          at = t => {
            t = ((t % n) + n) % n;
            const i = min(n - 1, floor(t)),
              u = t - i,
              a = P[(i - 1 + n) % n],
              b = P[i],
              c = P[(i + 1) % n],
              d = P[(i + 2) % n],
              r = [0, 1, 2].map(
                k =>
                  b[k] +
                  u *
                    ((c[k] - a[k]) / 2 +
                      u * (a[k] - 2.5 * b[k] + 2 * c[k] - 0.5 * d[k] + u * (1.5 * (b[k] - c[k]) + (d[k] - a[k]) / 2))),
              );
            return [s * r[0], -s * r[1], r[2]];
          };
        return { f: at, a: 0, b: n, n, closed: true };
      }),
      { cell: o.cell || s * 0.13, depth: true },
    );
  }

  /* ---------- log-aesthetic curves: radius to the power alpha grows in proportion to length ---------- */
  const GX = [
      -0.9602898564975363, -0.7966664774136267, -0.525532409916329, -0.1834346424956498, 0.1834346424956498,
      0.525532409916329, 0.7966664774136267, 0.9602898564975363,
    ],
    GW = [
      0.1012285362903763, 0.2223810344533745, 0.3137066458778873, 0.362683783378362, 0.362683783378362,
      0.3137066458778873, 0.2223810344533745, 0.1012285362903763,
    ];
  function bendAt(k0, k1, al, u) {
    // curvature a fraction u of the way along
    if (abs(k0 - k1) <= 1e-12 * (abs(k0) + abs(k1))) return k0;
    if (abs(al) < 1e-9) return sign(k0) * exp(log(abs(k0)) * (1 - u) + log(abs(k1)) * u);
    const p = -al,
      S = k => sign(k) * abs(k) ** p,
      v = S(k0) * (1 - u) + S(k1) * u;
    return sign(v) * abs(v) ** (1 / p);
  }
  function turning(k0, k1, al) {
    // u -> the integral of the curvature from 0 to u, in closed form
    if (abs(k0 - k1) <= 1e-9 * (abs(k0) + abs(k1)) || al == -1) return u => u * (k0 + ((k1 - k0) * u) / 2);
    const p = -al,
      sg = sign(k0) || sign(k1);
    if (abs(al) < 1e-9) {
      const a = log(abs(k0)),
        b = log(abs(k1)) - a,
        c = (sg * exp(a)) / b;
      return u => c * (exp(b * u) - 1);
    }
    const S = k => sign(k) * abs(k) ** p,
      a = S(k0),
      b = S(k1) - a;
    if (abs(p + 1) < 1e-9) {
      const l = log(abs(a));
      return u => (log(abs(a + b * u)) - l) / b;
    }
    const q = 1 / p + 1,
      c = 1 / (q * b),
      g = abs(a) ** q;
    return u => c * (abs(a + b * u) ** q - g);
  }
  const heading = (k0, k1, al, u) => turning(k0, k1, al)(u);
  function chordOf(k0, k1, al, m = 6) {
    const h = turning(k0, k1, al);
    let x = 0,
      y = 0;
    for (let i = 0; i < m; i++)
      for (let j = 0; j < 8; j++) {
        const t = h((i + (GX[j] + 1) / 2) / m),
          w = GW[j] / 2 / m;
        x += w * cos(t);
        y += w * sin(t);
      }
    return [x, y];
  }
  function findZero(f, a, b, fa, fb, tol) {
    // where f changes sign between a and b (Chandrupatla's method: inverse quadratic steps, halving when they cannot be trusted)
    let c = a,
      fc = fa,
      t = 0.5,
      m = a;
    for (let i = 0; i < 70; i++) {
      const x = a + t * (b - a),
        fx = f(x);
      if (fx > 0 == fa > 0) {
        c = a;
        fc = fa;
      } else {
        c = b;
        b = a;
        fc = fb;
        fb = fa;
      }
      a = x;
      fa = fx;
      const near = abs(fa) < abs(fb);
      m = near ? a : b;
      if (fa == 0 || fb == 0) return m;
      const lim = (4e-16 * abs(m) + tol) / abs(b - c);
      if (lim > 0.5) return m;
      const xi = (a - b) / (c - b),
        ph = (fa - fb) / (fc - fb);
      t =
        ph * ph < xi && (1 - ph) ** 2 < 1 - xi
          ? ((fa / (fb - fa)) * fc) / (fb - fc) + (((((c - a) / (b - a)) * fa) / (fc - fa)) * fb) / (fc - fb)
          : 0.5;
      t = clamp(t, lim, 1 - lim);
    }
    return m;
  }
  function aestheticSegment(t0, t1, alpha, hint) {
    // unit length, leaves the chord at angle t0 and meets it again at angle t1; alpha is the slope of the log-curvature graph
    if (abs(t0) < 1e-12 && abs(t1) < 1e-12) return { k0: 0, k1: 0, alpha, t0, t1, chord: 1 };
    const S = t0 + t1,
      s = sign(S) || 1,
      bends = t0 * t1 <= 1e-9 * (t0 * t0 + t1 * t1) || abs(S) < 1e-9;
    const make = (k0, k1, al) => {
      const [x, y] = chordOf(k0, k1, al);
      return { k0, k1, alpha: al, t0, t1, chord: hypot(x, y) };
    };
    if (!bends) {
      const kk = r => {
          const h = heading(exp(-r / 2), exp(r / 2), alpha, 1);
          return [(S / h) * exp(-r / 2), (S / h) * exp(r / 2)];
        },
        err = r => {
          const k = kk(r),
            [x, y] = chordOf(...k, alpha);
          return atan2(y * s, x * s * s) * s - t0;
        };
      const fa = err(-12) * s,
        fb = err(12) * s;
      if (fa * fb < 0) {
        const g = make(...kk(findZero(r => err(r) * s, -12, 12, fa, fb, 1e-13)), alpha);
        if (g.chord > 0.02) return g;
      }
    }
    const both = (k0, k1, most) => {
        // curvature may pass through zero as long as alpha is negative: solve for both ends at once
        const f = (u, v) => {
            const [x, y] = chordOf(u, v, alpha, 12);
            return [heading(u, v, alpha, 1) - S, y * cos(t0) - x * sin(t0)];
          },
          size = v => hypot(v[0], v[1]);
        let v = f(k0, k1);
        for (let i = 0; i < most; i++) {
          if (size(v) < 1e-11) break;
          const h = 1e-6,
            a = f(k0 + h, k1),
            b = f(k0, k1 + h),
            A = (a[0] - v[0]) / h,
            B1 = (b[0] - v[0]) / h,
            C1 = (a[1] - v[1]) / h,
            D1 = (b[1] - v[1]) / h,
            w = A * D1 - B1 * C1;
          if (abs(w) < 1e-14) break;
          const p = -(v[0] * D1 - v[1] * B1) / w,
            q = -(A * v[1] - C1 * v[0]) / w;
          let z = 1,
            n = null;
          while (z > 1e-4) {
            n = f(k0 + z * p, k1 + z * q);
            if (size(n) < size(v)) break;
            z /= 2;
          }
          if (z <= 1e-4) break;
          k0 += z * p;
          k1 += z * q;
          v = n;
        }
        if (!(size(v) < 1e-9)) return null;
        const g = make(k0, k1, alpha);
        return g.chord > 0.02 ? g : null;
      },
      curved = alpha < 0 && abs(alpha + 1) > 1e-9;
    if (curved && hint) {
      const g = both(...hint, 8);
      if (g) return g;
    }
    let d = 0;
    {
      const f = x => {
        const [, y] = chordRot(S, x, t0);
        return y;
      };
      let a = -1,
        b = 1;
      const w = 6 * PI;
      let lo = f(0),
        best = null;
      for (let r = 0.5; r <= w && !best; r *= 1.35) {
        if (f(r) * lo <= 0) best = [0, r];
        else if (f(-r) * lo <= 0) best = [-r, 0];
      }
      if (!best) return null;
      [a, b] = best;
      d = findZero(f, a, b, f(a), f(b), 1e-14);
    }
    if (curved) {
      const g = both(S - d, S + d, 40);
      if (g) return g;
    } // starting from the clothoid
    return make(S - d, S + d, -1); // an S-bend, or angles this alpha cannot reach: the straight-line curvature of a clothoid
  }
  function chordRot(S, d, t0) {
    const [x, y] = chordOf(S - d, S + d, -1, 10);
    return [x * cos(t0) + y * sin(t0), y * cos(t0) - x * sin(t0)];
  }
  const curvature = (s, u) => bendAt(s.k0, s.k1, s.alpha, u);
  function walkSegment(s, n) {
    const o = [{ x: 0, y: 0, h: 0 }],
      T = turning(s.k0, s.k1, s.alpha);
    let x = 0,
      y = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 8; j++) {
        const h = T((i + (GX[j] + 1) / 2) / n),
          w = GW[j] / 2 / n;
        x += w * cos(h);
        y += w * sin(h);
      }
      o.push({ x, y, h: T((i + 1) / n) });
    }
    return o;
  }
  function logCurvature(s, n = 40) {
    // log radius against log(radius times the rate at which length passes per unit of radius), measured by differences
    if (s.k0 * s.k1 <= 0 || abs(log(abs(s.k1 / s.k0))) < 1e-6) return [];
    const o = [],
      e = 1e-4;
    for (let i = 0; i <= n; i++) {
      const u = 0.02 + (0.96 * i) / n,
        r = 1 / abs(curvature(s, u)),
        a = 1 / abs(curvature(s, u - e)),
        b = 1 / abs(curvature(s, u + e));
      if (abs(b - a) > 1e-14) o.push([log(r), log((r * 2 * e) / abs(b - a))]);
    }
    return o;
  }
  function slope(L) {
    const n = L.length,
      mx = L.reduce((s, p) => s + p[0], 0) / n,
      my = L.reduce((s, p) => s + p[1], 0) / n;
    let a = 0,
      b = 0;
    for (const [x, y] of L) {
      a += (x - mx) * (y - my);
      b += (x - mx) ** 2;
    }
    return a / b;
  }
  const directions = A => {
    const l = A.seg.map(g => g.dir);
    return A.closed ? l : [...l, A.seg[A.seg.length - 1].dirEnd];
  };
  function aesthetic(P, alpha, closed, how) {
    // how: true for a quick solution, or a list of directions to use as they are
    // through all points; the directions are chosen so that the curvature agrees where two pieces meet
    const n = P.length,
      m = closed ? n : n - 1,
      C = [],
      D = [];
    if (n < 2) return null;
    for (let i = 0; i < m; i++) {
      const a = P[i],
        b = P[(i + 1) % n];
      C.push(atan2(b[1] - a[1], b[0] - a[0]));
      D.push(max(1e-6, hypot(b[0] - a[0], b[1] - a[1])));
    }
    const wrap = a => a - TAU * round(a / TAU),
      prev = i => (closed ? (i - 1 + m) % m : i - 1);
    const th = P.map((_, i) => {
      const a = closed || i > 0 ? prev(i) : null,
        b = closed || i < m ? i : null;
      if (a == null) return C[0] - (m > 1 ? wrap(C[1] - C[0]) / 2 : 0);
      if (b == null) return C[m - 1] + (m > 1 ? wrap(C[m - 1] - C[m - 2]) / 2 : 0);
      const d = wrap(C[b] - C[a]);
      return C[a] + (d * D[b]) / (D[a] + D[b]);
    });
    const last = [],
      memo = new Map(),
      seg = (i, a, b) => {
        const t0 = wrap(C[i] - a),
          t1 = wrap(b - C[i]),
          id = i + '|' + t0.toFixed(12) + '|' + t1.toFixed(12);
        let s = memo.get(id);
        if (s === undefined) {
          const h = last[i];
          s = aestheticSegment(
            t0,
            t1,
            alpha,
            h && h.alpha == alpha && abs(h.t0 - t0) + abs(h.t1 - t1) < 1e-4 ? [h.k0, h.k1] : null,
          );
          memo.set(id, s);
          last[i] = s;
        }
        return s;
      },
      ends = (i, A) => {
        const s = seg(i, A[i], A[(i + 1) % n]);
        if (!s) return null;
        const L = D[i] / s.chord;
        return [s.k0 / L, s.k1 / L];
      },
      scale = D.reduce((s, x) => s + x, 0) / m;
    const res = A => {
        const E = [];
        for (let i = 0; i < m; i++) {
          const e = ends(i, A);
          if (!e) return null;
          E.push(e);
        }
        const r = [];
        for (let i = 0; i < n; i++) {
          if (!closed && (i == 0 || i == n - 1)) {
            r.push(i ? (E[m - 1][1] - E[m - 1][0]) * scale * 0.5 : (E[0][0] - E[0][1]) * scale * 0.5);
            continue;
          }
          r.push((E[prev(i)][1] - E[i][0]) * scale);
        }
        return r;
      },
      size = r => (r ? sqrt(r.reduce((s, x) => s + x * x, 0)) : Infinity);
    const given = Array.isArray(how);
    let A = given ? how.slice() : th.slice(),
      r = given ? null : res(A),
      e = size(r);
    let J = null,
      fast = false;
    for (let g = 0; g < (how ? 12 : 26) && r && e > (how ? 1e-7 : 1e-9); g++) {
      const old = e;
      if (!fast) {
        J = Array.from({ length: n }, () => new Float64Array(n));
        const h = 1e-5;
        for (let j = 0; j < n; j++) {
          const Q = A.slice();
          Q[j] += h;
          const q = res(Q);
          if (!q) continue;
          for (const i of [j - 1, j, j + 1, 0, n - 1].map(x => (closed ? (x + n) % n : x)))
            if (i >= 0 && i < n) J[i][j] = (q[i] - r[i]) / h;
        }
      }
      const d = solve(
        J,
        r.map(x => -x),
      );
      if (!d) break;
      let k = 1,
        ok = false;
      const big = max(...d.map(abs));
      if (big > 0.6) k = 0.6 / big;
      for (let z = 0; z < 9; z++, k /= 2) {
        const Q = A.map((x, i) => x + k * d[i]),
          q = res(Q),
          f = size(q);
        if (f < e * (1 - 1e-4 * k)) {
          A = Q;
          r = q;
          e = f;
          ok = true;
          break;
        }
      }
      if (!ok) {
        if (!fast) break;
        fast = false;
        continue;
      }
      fast = e < old * 0.2;
    } // slopes are only measured again when the last step gained little
    const S = [];
    for (let i = 0; i < m; i++) {
      const s = seg(i, A[i], A[(i + 1) % n]) ||
          aestheticSegment(wrap(C[i] - A[i]), wrap(A[(i + 1) % n] - C[i]), -1) || {
            k0: 0,
            k1: 0,
            alpha: -1,
            t0: 0,
            t1: 0,
            chord: 1,
          },
        L = D[i] / s.chord;
      S.push({
        s,
        L,
        p: P[i],
        q: P[(i + 1) % n],
        dir: A[i],
        dirEnd: A[i] + s.t0 + s.t1,
        kStart: s.k0 / L,
        kEnd: s.k1 / L,
      });
    }
    let jump = 0;
    for (let i = 0; i < m; i++) {
      const b = S[i + 1] || (closed && S[0]);
      if (b) jump = max(jump, abs(S[i].kEnd - b.kStart) * scale);
    }
    return { seg: S, jump, closed: !!closed, len: S.reduce((s, g) => s + g.L, 0) };
  }
  function solve(M, b) {
    const n = b.length;
    M = M.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (abs(M[r][i]) > abs(M[p][i])) p = r;
      if (abs(M[p][i]) < 1e-12) return null;
      [M[p], M[i]] = [M[i], M[p]];
      for (let r = i + 1; r < n; r++) {
        const f = M[r][i] / M[i][i];
        if (f) for (let k = i; k <= n; k++) M[r][k] -= f * M[i][k];
      }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = M[i][n];
      for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k];
      x[i] = s / M[i][i];
    }
    return x;
  }
  function trace(A, step = 6) {
    // an aesthetic spline as points with their direction and curvature
    const o = [];
    A.seg.forEach((g, i) => {
      const n = max(4, ceil(g.L / step)),
        W = walkSegment(g.s, n),
        c = cos(g.dir),
        s = sin(g.dir),
        last = i == A.seg.length - 1;
      W.forEach((w, j) => {
        if (j == n && (!last || A.closed)) return;
        o.push({
          p: [g.p[0] + g.L * (w.x * c - w.y * s), g.p[1] + g.L * (w.x * s + w.y * c)],
          h: g.dir + w.h,
          k: curvature(g.s, j / n) / g.L,
          seg: i,
        });
      });
    });
    return o;
  }
  function tieSpline(A, o = {}) {
    const n = A.seg.length,
      W = A.seg.map(g => {
        const m = clamp(ceil(g.L / 14), 4, 60),
          w = walkSegment(g.s, m),
          c = cos(g.dir),
          s = sin(g.dir);
        return {
          m,
          L: g.L,
          P: w.map(q => [g.p[0] + g.L * (q.x * c - q.y * s), g.p[1] + g.L * (q.x * s + q.y * c)]),
          T: w.map(q => [cos(q.h + g.dir), sin(q.h + g.dir)]),
        };
      }),
      Bz = W.flatMap(w =>
        Array.from({ length: w.m }, (_, i) => {
          const l = w.L / w.m / 3,
            a = w.P[i],
            b = w.P[i + 1],
            u = w.T[i],
            v = w.T[i + 1];
          return [a, [a[0] + u[0] * l, a[1] + u[1] * l], [b[0] - v[0] * l, b[1] - v[1] * l], b];
        }),
      );
    const N = Bz.length,
      B2 = Bz.map((b, i) => (i && b[0] !== Bz[i - 1][3] ? [Bz[i - 1][3], b[1], b[2], b[3]] : b));
    if (A.closed) B2[N - 1] = [B2[N - 1][0], B2[N - 1][1], B2[N - 1][2], B2[0][0]];
    return tie([{ B: B2, closed: A.closed }], { cell: o.cell || 40, flip: o.flip });
  }

  /* ---------- a tree grammar: a panel becomes a frame round a smaller panel, or two panels side by side, or a finished motif ---------- */
  function grammar(o) {
    // every copy of a panel is rewritten the same way, so the drawing keeps its mirrors.  Units: one cell; dots sit on whole numbers
    const { rows: p, cols: q } = o,
      c = o.cell || 40,
      R = K.rng((o.seed || 1) * 2654435),
      rules = o.rules || ['frame', 'split', 'knot', 'cross'],
      steps = [],
      used = new Map(),
      object = K.panel(p, q, c),
      X = v => (v - (q - 1) / 2) * c,
      Y = v => (v - (p - 1) / 2) * c,
      whole = v => abs(v - round(v)) < 1e-6;
    const bar = (x0, y0, x1, y1) => {
      const W = [],
        flat = y0 == y1,
        line = flat ? y0 : x0,
        kind = whole(line) ? 1 : 2,
        a = flat ? x0 : y0,
        b = flat ? x1 : y1;
      if (whole(a) != whole(line) || whole(b) != whole(line)) return W;
      for (let v = a; v < b - 1e-6; v++) {
        const x = flat ? v + 0.5 : line,
          y = flat ? line : v + 0.5;
        if (x < 0 || y < 0 || x > q - 1 || y > p - 1) continue;
        W.push({
          x: X(x),
          y: Y(y),
          s: kind,
          id: x + ',' + y,
          a: flat ? [X(v), Y(line)] : [X(line), Y(v)],
          b: flat ? [X(v + 1), Y(line)] : [X(line), Y(v + 1)],
        });
      }
      return W;
    };
    const start = { x0: -0.5, y0: -0.5, x1: q - 0.5, y1: p - 0.5 };
    let front = [[start]];
    const add = (rule, kind, regions, bars, depth, text) => {
      const W = [];
      for (const b of bars)
        if (!used.has(b.id)) {
          used.set(b.id, b.s);
          W.push(b);
        }
      if (!W.length) return false;
      steps.push({ rule, text, depth, regions, walls: W });
      return true;
    };
    for (let d = 0; d < (o.depth || 3) && front.length; d++) {
      const next = [];
      for (const copies of front) {
        const r = copies[0],
          w = r.x1 - r.x0,
          h = r.y1 - r.y0,
          can = [];
        if (rules.includes('frame') && min(w, h) >= 4) can.push('frame');
        if (rules.includes('split') && max(w, h) >= 5 && min(w, h) >= 2)
          can.push(...(max(w, h) > 1.6 * min(w, h) ? ['split', 'split', 'split'] : ['split']));
        if (rules.includes('knot') && min(w, h) >= 2) can.push('knot');
        if (rules.includes('cross') && min(w, h) >= 3) can.push('cross');
        if (!can.length) continue;
        const last = d == o.depth - 1,
          more = can.filter(x => x == 'frame' || x == 'split');
        if (!last && more.length && R() < 0.85) {
          can.length = 0;
          can.push(...more);
        }
        const pick =
          d == 0 && can.includes('frame') && o.frame !== false
            ? 'frame'
            : last && can.some(x => x == 'knot' || x == 'cross')
              ? can.filter(x => x == 'knot' || x == 'cross')[
                  floor(R() * can.filter(x => x == 'knot' || x == 'cross').length)
                ]
              : can[floor(R() * can.length)];
        if (pick == 'frame') {
          const most = min(2, (min(w, h) - 2) / 2),
            k = 1 + floor(R() * (floor(2 * (most - 1)) + 1)) / 2,
            gate = 1 + floor(R() * 2),
            kids = [],
            bars = [];
          for (const c of copies) {
            const a = { x0: c.x0 + k, y0: c.y0 + k, x1: c.x1 - k, y1: c.y1 - k };
            kids.push(a);
            for (const [flat, line] of [
              [1, a.y0],
              [1, a.y1],
              [0, a.x0],
              [0, a.x1],
            ]) {
              const u = flat ? a.x0 : a.y0,
                v = flat ? a.x1 : a.y1,
                L = v - u,
                g = L >= 3 ? min(gate, L - 2) : 0,
                m = (L - g) / 2,
                e = whole(m) ? m : floor(m),
                o1 = flat ? [u, line, u + e, line] : [line, u, line, u + e],
                o2 = flat ? [v - e, line, v, line] : [line, v - e, line, v];
              bars.push(...bar(...o1), ...bar(...o2));
            }
          }
          if (add('frame', 1, copies, bars, d, `P → frame(${2 * k}, P)`)) next.push(kids);
          else next.push(copies);
        } else if (pick == 'split') {
          const wide = w >= h,
            L = wide ? w : h,
            kids = [],
            bars = [],
            mid = L / 2;
          for (const c of copies) {
            const m = (wide ? c.x0 : c.y0) + mid,
              u = wide ? c.y0 : c.x0,
              v = wide ? c.y1 : c.x1,
              H = v - u;
            kids.push(wide ? { ...c, x1: m } : { ...c, y1: m }, wide ? { ...c, x0: m } : { ...c, y0: m });
            const u1 = whole(u) == whole(m) ? u : u + 0.5,
              v1 = whole(v) == whole(m) ? v : v - 0.5,
              g = v1 - u1 >= 3 ? 1 : 0,
              e = floor((v1 - u1 - g) / 2 + 1e-6);
            if (e < 1) continue;
            const line = (a, b) => (wide ? bar(m, a, m, b) : bar(a, m, b, m));
            bars.push(...line(u1, u1 + e), ...line(v1 - e, v1));
          }
          if (add('split', 1, copies, bars, d, 'P → P | P')) next.push(kids);
          else next.push(copies);
        } else {
          const bars = [];
          for (const c of copies) {
            const mx = (c.x0 + c.x1) / 2,
              my = (c.y0 + c.y1) / 2,
              W = c.x1 - c.x0,
              H = c.y1 - c.y0;
            if (pick == 'knot') {
              const flat = W >= H,
                L = max(1, floor((flat ? W : H) / 2 - 0.5)),
                n =
                  whole((flat ? mx : my) - L / 2) == whole(flat ? my : mx)
                    ? L
                    : L + 1 < (flat ? W : H) - 1
                      ? L + 1
                      : L - 1;
              if (n > 0)
                bars.push(...(flat ? bar(mx - n / 2, my, mx + n / 2, my) : bar(mx, my - n / 2, mx, my + n / 2)));
            } else
              for (const [sx, sy] of [
                [1, 1],
                [1, -1],
                [-1, 1],
                [-1, -1],
              ]) {
                const ox = whole(mx) == whole(my) ? 1 : 0.5,
                  x = mx + sx * ox,
                  y = my + sy * (whole(x) == whole(my + sy) ? 1 : 0.5);
                const a = min(x, x + sx),
                  b = max(x, x + sx),
                  e = min(y, y + sy),
                  f = max(y, y + sy);
                if (x + sx < c.x1 && x + sx > c.x0) bars.push(...bar(a, y, b, y));
                if (y + sy < c.y1 && y + sy > c.y0) bars.push(...bar(x, e, x, f));
              }
          }
          add(pick, 0, copies, bars, d, pick == 'knot' ? 'P → bar' : 'P → corners');
        }
      }
      front = next;
    }
    if (!steps.length) {
      const m = [(q - 1) / 2, (p - 1) / 2];
      add('knot', 0, [start], bar(floor(m[0]), floor(m[1]), floor(m[0]) + 1, floor(m[1])), 0, 'P → bar');
    }
    return { object, steps, walls: steps.flatMap(s => s.walls), cell: c };
  }

  const C = {
    tie,
    roomOf,
    FRIEZES,
    EASY,
    friezePoint,
    friezeSymmetry,
    anyFrieze,
    rope,
    crossingsPerRepeat,
    rosettePoint,
    rosette,
    rational,
    pretzel,
    braid,
    word,
    determinant,
    colouring,
    fraction,
    expand,
    crossingNumber,
    nameOf,
    torusKnot,
    lissajous,
    chebyshev,
    cable,
    clearance,
    shadow,
    aestheticSegment,
    curvature,
    walkSegment,
    logCurvature,
    slope,
    aesthetic,
    directions,
    trace,
    tieSpline,
    grammar,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = C;
  else root.Curves = C;
})(typeof globalThis != 'undefined' ? globalThis : this);
