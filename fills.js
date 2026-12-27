/* One line that fills a closed shape.
   fermat(): level lines of the distance to the outline, cut and re-joined into double spirals, and every pocket spliced into its neighbour (after Zhao et al., Connected Fermat Spirals, 2016).
   maze():   a random tree on coarse cells, and the loop that walks all the way round it. */
(function (root) {
  'use strict';
  const M = typeof module != 'undefined' && module.exports ? require('./motifs.js') : root.Motifs,
    K = typeof module != 'undefined' && module.exports ? require('./engine.js') : root.Knot,
    { field, levels } = K;
  const { min, max, abs, round, floor, ceil, hypot, sqrt, exp } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1]),
    lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const areaOf = P => {
    let s = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    return s / 2;
  };

  class Loop {
    // a closed curve measured by length; every one is turned the same way
    constructor(P, step) {
      if (areaOf(P) < 0) P = P.slice().reverse();
      let c = [0];
      for (let i = 0; i < P.length; i++) c.push(c[i] + dist(P[i], P[(i + 1) % P.length]));
      const n = max(8, round(c[P.length] / step)),
        Q = [];
      let j = 0;
      for (let i = 0; i < n; i++) {
        const s = (c[P.length] * i) / n;
        while (c[j + 1] < s) j++;
        Q.push(lerp(P[j], P[(j + 1) % P.length], (s - c[j]) / (c[j + 1] - c[j] || 1)));
      }
      this.P = Q;
      c = [0];
      for (let i = 0; i < n; i++) c.push(c[i] + dist(Q[i], Q[(i + 1) % n]));
      this.c = c;
      this.len = c[n];
      this.area = abs(areaOf(Q));
      this.busy = [];
    }
    at(s) {
      const n = this.P.length,
        c = this.c;
      s = ((s % this.len) + this.len) % this.len;
      let a = 0,
        b = n;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        c[m] <= s ? (a = m) : (b = m);
      }
      return lerp(this.P[a], this.P[(a + 1) % n], (s - c[a]) / (c[a + 1] - c[a] || 1));
    }
    near(p) {
      let d = Infinity,
        s = 0;
      const n = this.P.length;
      for (let i = 0; i < n; i++) {
        const a = this.P[i],
          b = this.P[(i + 1) % n],
          x = b[0] - a[0],
          y = b[1] - a[1],
          l = x * x + y * y || 1e-12,
          t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l, 0, 1),
          e = hypot(a[0] + t * x - p[0], a[1] + t * y - p[1]);
        if (e < d) {
          d = e;
          s = this.c[i] + t * (this.c[i + 1] - this.c[i]);
        }
      }
      return [s, d];
    }
    part(a, b, step) {
      const o = [],
        L = b - a,
        n = max(2, ceil(abs(L) / step));
      for (let i = 0; i <= n; i++) o.push(this.at(a + (L * i) / n));
      return o;
    } // from a to b, forwards when b > a
    free(s, w) {
      return this.busy.every(([a, b]) => {
        const m = (a + b) / 2,
          d = abs(((((s - m) % this.len) + 1.5 * this.len) % this.len) - this.len / 2);
        return d > (b - a) / 2 + w;
      });
    }
  }

  /* ---------- connected Fermat spirals ---------- */
  function fermat(polys, holes, d, o = {}) {
    const h = max(d / 5.5, 1.2),
      f = field(polys, holes, h, o.soft == null ? (0.28 * d) / h : o.soft);
    let deep = 0;
    for (const v of f.D) deep = max(deep, v);
    if (deep < 0.42 * d) return [];
    const n = max(1, round(deep / d)),
      D = clamp(deep / n, 0.86 * d, 1.16 * d),
      st = D / 5.5,
      all = [];
    for (let i = 0; (i + 0.5) * D < deep; i++)
      for (const P of levels(f, (i + 0.5) * D)) {
        const l = new Loop(P, st);
        if (l.len > 2.1 * D) all.push(l);
      }
    all.sort((a, b) => b.area - a.area);
    const roots = [];
    all.forEach((l, i) => {
      l.kids = [];
      let p = null;
      for (let j = 0; j < i; j++) if (K.inside(all[j].P, l.P[0]) && (!p || all[j].area < p.area)) p = all[j];
      l.up = p;
      p ? p.kids.push(l) : roots.push(l);
    });
    const W = 2.5 * D,
      dir = (l, s) => {
        const a = l.at(s - D * 0.4),
          b = l.at(s + D * 0.4),
          x = b[0] - a[0],
          y = b[1] - a[1],
          m = hypot(x, y) || 1;
        return [x / m, y / m];
      },
      ease = t => t * t * (3 - 2 * t);
    const cap = (a, b, u) => {
      const m = lerp(a, b, 0.5),
        r = min(dist(a, b) / 2, 0.62 * D),
        v = [(a[0] - b[0]) / 2, (a[1] - b[1]) / 2];
      return [1, 2, 3, 4, 5].map(i => {
        const t = (i * Math.PI) / 6;
        return [m[0] + v[0] * Math.cos(t) + u[0] * r * Math.sin(t), m[1] + v[1] * Math.cos(t) + u[1] * r * Math.sin(t)];
      });
    }; // a half circle from a to b on the side u
    const slide = (A, a0, a1, B, b0, b1) => {
      const k = 14,
        o = [];
      for (let i = 1; i < k; i++) {
        const t = i / k;
        o.push(lerp(A.at(a0 + (a1 - a0) * t), B.at(b0 + (b1 - b0) * t), ease(t)));
      }
      return o;
    };
    const build = (first, host, skip, alone) => {
      // all nested loops from `first` inwards as one path whose two ends lie side by side; host: the loop outside it that it is spliced into; skip: how many places to pass over
      const L = [first];
      for (let l = first; l.kids.length;) {
        l = l.kids.reduce((a, b) => (b.area > a.area ? b : a));
        L.push(l);
      }
      const places = [],
        tries = max(12, min(90, ceil(first.len / (D * 0.5))));
      const wide = m => L.slice(0, m + 1).map(l => min(m == 0 ? 1.9 * D : m == 1 && !host ? 2 * D : W, 0.42 * l.len)),
        all_ = L.length - 1,
        w0 = wide(all_);
      for (let i = 0; i < tries; i++) {
        const s = (first.len * i) / tries,
          p = first.at(s);
        let cost = 0,
          q = null;
        if (host) {
          const [hs, hd] = host.near(p);
          if (hd > 2.4 * D || !host.free(hs - (all_ ? w0[0] / 2 : 0), w0[0] / 2 + 0.35 * D)) continue;
          q = hs;
          cost += 6 * abs(hd / D - 1);
        }
        const R = [s];
        let r = p;
        for (let k = 1; k <= all_; k++) {
          const [t, e] = L[k].near(r);
          R.push(t);
          r = L[k].at(t);
          cost += (e / D - 1) ** 2 * 2;
        }
        for (let k = 0; k <= all_; k++) {
          const a = dir(L[k], R[k]),
            b = dir(L[k], R[k] - w0[k]);
          cost += ((1 - a[0] * b[0] - a[1] * b[1]) * 1.2) / (1 + k * 0.3);
        }
        places.push({ cost: cost / sqrt(all_ + 1), R, q });
      }
      places.sort((a, b) => a.cost - b.cost);
      const pick = [];
      for (const c of places)
        if (
          pick.every(z => {
            const g = abs(z.R[0] - c.R[0]);
            return min(g, first.len - g) > 1.4 * D;
          })
        )
          pick.push(c);
      const best = pick[skip || 0];
      if (!best) return null;
      for (const [m, turn] of alone
        ? [[0, 1]]
        : [
            [all_, 1],
            [all_, 0],
            [all_, -1],
            [all_ - 1, 1],
            [all_ - 1, 0],
            [all_ - 2, 1],
          ]) {
        if (m < 0 || (m < 1 && all_ > 1 && host == null)) continue;
        const w = wide(m),
          R = best.R,
          S = k => R[k] - w[k],
          path = k => L[k].part(R[k], S(k) + L[k].len, st);
        let out; // the innermost loops may be too small to turn round in: then leave the last ones out
        if (!m) {
          const mid = R[0],
            g = w[0] / 2;
          out = {
            a: L[0].part(mid + g, mid - g + L[0].len, st),
            single: true,
            R: mid,
            g,
            busy: [[L[0], [mid - g, mid + g]]],
          };
        } else {
          const arm = k => {
              const o = [];
              for (let i = k; i <= m; i += 2) {
                o.push(...path(i));
                if (i + 2 <= m) o.push(...slide(L[i], S(i), R[i], L[i + 2], S(i + 2), R[i + 2]));
              }
              return o;
            },
            A = arm(0),
            B = arm(1),
            ia = m % 2 ? m - 1 : m,
            ib = m % 2 ? m : m - 1,
            u = dir(L[m], S(m)).map(x => x * turn);
          out = {
            a: [...A, ...(turn ? cap(L[ia].at(S(ia)), L[ib].at(S(ib)), u) : []), ...B.reverse()],
            busy: L.slice(0, m + 1).map((l, k) => [l, [S(k) - 0.3 * D, R[k] + 0.3 * D]]),
          };
        } // in along the even loops, out along the odd ones
        out.L = L;
        out.m = m;
        out.w = w;
        out.best = best;
        if (!knots(shut(out))) return out;
      }
      return build(first, host, (skip || 0) + 1, alone);
    };
    const shut = g => {
      const P = g.a;
      if (g.single) {
        const l = g.L[0];
        return l.part(g.R, g.R + l.len, st).slice(0, -1);
      }
      const u = dir(g.L[0], g.best.R[0]);
      return [...P, ...cap(P[P.length - 1], P[0], [-u[0], -u[1]])];
    }; // the same path as a loop of its own
    const splice = (g, host) => {
      // the cut to make in the host: [from, to, points that replace the stretch]
      const { L, w, best } = g;
      if (g.single) {
        const q = best.q,
          r = w[0] / 2,
          a = host.at(q - r),
          b = host.at(q + r),
          u = dir(host, q),
          v = [-u[0], -u[1]],
          P = g.a.slice().reverse();
        return [q - r, q + r, [...cap(a, P[0], u), ...P, ...cap(P[P.length - 1], b, v)]];
      }
      const q = best.q,
        a = q - w[0],
        u = dir(host, q),
        P = g.a.slice().reverse();
      return [
        a,
        q,
        [
          ...slide(host, a, q, L[1], best.R[1] - w[1], best.R[1]),
          ...P,
          ...cap(P[P.length - 1], host.at(q), [-u[0], -u[1]]),
        ],
      ];
    };
    const spot = (P, p) => {
        let b = null,
          d = 0.5 * D;
        P.forEach((q, i) => {
          const e = dist(p, q);
          if (e < d) {
            d = e;
            b = i;
          }
        });
        return b;
      },
      sew = (P, host, c) => {
        const i = spot(P, host.at(c[0])),
          j = spot(P, host.at(c[1]));
        if (i == null || j == null) return null;
        const n = P.length,
          keep = [];
        if ((j - i + n) % n <= (i - j + n) % n) {
          for (let k = j; k != i; k = (k + 1) % n) keep.push(P[k]);
          keep.push(P[i]);
          return [...keep, ...c[2]];
        }
        for (let k = i; k != j; k = (k + 1) % n) keep.push(P[k]);
        keep.push(P[j]);
        return [...keep, ...c[2].slice().reverse()];
      };
    const out = [];
    for (const r of roots) {
      const g = build(r, null);
      if (!g) continue;
      const settle = g => {
        g.busy.forEach(([l, z]) => l.busy.push(z));
        return g.L.slice(0, g.m + 1).flatMap((l, k) =>
          l.kids.filter(x => x != g.L[k + 1] || k == g.m).map(x => [x, l]),
        );
      };
      let P = shut(g),
        todo = settle(g);
      while (todo.length) {
        todo.sort((a, b) => b[0].area - a[0].area);
        const [kid, host] = todo.shift();
        for (const [t, alone] of [0, 1, 2, 3, 4, 5, 6, 7]
          .flatMap(t => [
            [t, false],
            [t, true],
          ])
          .sort((a, b) => a[1] - b[1])) {
          const k = build(kid, host, t, alone);
          if (!k) continue;
          const c = splice(k, host),
            Q = sew(P, host, c);
          if (!Q || knots(Q)) continue;
          P = Q;
          host.busy.push([c[0], c[1]]);
          todo.push(...settle(k));
          break;
        }
      } // a pocket goes in at the first place where nothing gets crossed
      P = even(P, D / 4.5);
      const Q = relax(P, f, D, o.steps == null ? 70 : o.steps);
      out.push({ pts: knots(Q) ? P : Q, closed: true, gap: D, rough: P });
    }
    return out;
  }
  function even(P, step) {
    const c = [0];
    for (let i = 0; i < P.length; i++) c.push(c[i] + dist(P[i], P[(i + 1) % P.length]));
    const L = c[P.length],
      n = max(8, round(L / step)),
      o = [];
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = (L * i) / n;
      while (c[j + 1] < s) j++;
      o.push(lerp(P[j], P[(j + 1) % P.length], (s - c[j]) / (c[j + 1] - c[j] || 1)));
    }
    return o;
  }
  function relax(P, f, D, steps) {
    // neighbours push one another to an even distance while the line keeps itself smooth
    const n = P.length,
      st = D / 4.5,
      skip = ceil((1.9 * D) / st),
      X = P.map(p => p[0]),
      Y = P.map(p => p[1]),
      X0 = X.slice(),
      Y0 = Y.slice(),
      g = 1.2 * D,
      r0 = 1.2 * D,
      U = new Float64Array(n),
      V = new Float64Array(n);
    for (let t = 0; t < steps; t++) {
      const H = new Map();
      for (let i = 0; i < n; i++) {
        const k = floor(X[i] / g) * 65537 + floor(Y[i] / g),
          l = H.get(k);
        l ? l.push(i) : H.set(k, [i]);
      }
      for (let i = 0; i < n; i++) {
        const a = (i - 1 + n) % n,
          b = (i + 1) % n,
          a2 = (i - 2 + n) % n,
          b2 = (i + 2) % n;
        let u = 0.36 * ((X[a] + X[b]) / 2 - X[i]) + 0.1 * ((X[a2] + X[b2]) / 2 - X[i]),
          v = 0.36 * ((Y[a] + Y[b]) / 2 - Y[i]) + 0.1 * ((Y[a2] + Y[b2]) / 2 - Y[i]),
          px = 0,
          py = 0,
          w = 0;
        const cx = floor(X[i] / g),
          cy = floor(Y[i] / g);
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++) {
            const l = H.get((cx + x) * 65537 + cy + y);
            if (l)
              for (const j of l) {
                const e = abs(i - j);
                if (min(e, n - e) < skip) continue;
                const dx = X[i] - X[j],
                  dy = Y[i] - Y[j],
                  d2 = dx * dx + dy * dy;
                if (d2 > 1.000001 * r0 * r0) continue;
                const r = hypot(dx, dy);
                if (r >= r0 || r < 1e-6) continue;
                const q = (r0 - r) / r;
                px += dx * q * (r0 - r);
                py += dy * q * (r0 - r);
                w += r0 - r;
              }
          }
        if (w) {
          u += (0.3 * px) / w;
          v += (0.3 * py) / w;
        }
        const s = f.near(X[i], Y[i]);
        if (s < 0.5 * D) {
          const [gx, gy] = f.slope(X[i], Y[i]),
            q = min(0.3 * D, 0.5 * D - s) * 0.6;
          u += gx * q;
          v += gy * q;
        }
        u += 0.008 * (X0[i] - X[i]);
        v += 0.008 * (Y0[i] - Y[i]);
        const m = hypot(u, v),
          c = 0.09 * D;
        U[i] = m > c ? (u * c) / m : u;
        V[i] = m > c ? (v * c) / m : v;
      }
      for (let i = 0; i < n; i++) {
        X[i] += U[i];
        Y[i] += V[i];
      }
    }
    return X.map((x, i) => [x, Y[i]]);
  }
  function knots(P) {
    // does a closed line cross itself anywhere?
    const n = P.length,
      g = max(4, 2.2 * dist(P[0], P[1])),
      H = new Map(),
      side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0;
    for (let i = 0; i < n; i++) {
      const a = P[i],
        b = P[(i + 1) % n];
      for (let x = floor(min(a[0], b[0]) / g); x <= floor(max(a[0], b[0]) / g); x++)
        for (let y = floor(min(a[1], b[1]) / g); y <= floor(max(a[1], b[1]) / g); y++) {
          const k = x * 65537 + y,
            l = H.get(k);
          if (l)
            for (const j of l) {
              const e = abs(i - j);
              if (e < 2 || e > n - 2) continue;
              const u = P[j],
                v = P[(j + 1) % n];
              if (side(a, b, u) != side(a, b, v) && side(u, v, a) != side(u, v, b)) return true;
            }
          l ? l.push(i) : H.set(k, [i]);
        }
    }
    return false;
  }

  /* ---------- a loop that visits every cell once ---------- */
  function maze(polys, holes, d, o = {}) {
    const R = K.rng((o.seed || 1) * 7907),
      f = field(polys, holes, max(1.5, d / 5), 0),
      A = 2 * d;
    let best = null;
    const need = 0.46 * d,
      W = f.nx * f.h,
      H = f.ny * f.h;
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        const ox = f.x0 + (a * A) / 4,
          oy = f.y0 + (b * A) / 4,
          C = new Map();
        for (let j = 0; oy + j * A < f.y0 + H; j++)
          for (let i = 0; ox + i * A < f.x0 + W; i++) {
            let ok = true;
            for (const [u, v] of [
              [0.5, 0.5],
              [1.5, 0.5],
              [0.5, 1.5],
              [1.5, 1.5],
            ])
              if (f.near(ox + i * A + u * d, oy + j * A + v * d) < need) ok = false;
            if (ok) C.set(i + ',' + j, [i, j]);
          }
        if (!best || C.size > best.C.size) best = { C, ox, oy };
      }
    const { C, ox, oy } = best,
      E = [],
      par = new Map([...C.keys()].map(k => [k, k])),
      find = k => {
        while (par.get(k) != k) {
          par.set(k, par.get(par.get(k)));
          k = par.get(k);
        }
        return k;
      },
      order = o.order == null ? 0.4 : o.order;
    for (const [i, j] of C.values())
      for (const [u, v] of [
        [1, 0],
        [0, 1],
      ]) {
        if (!C.has(i + u + ',' + (j + v))) continue;
        const g = f.slope(ox + (i + 0.5 + u / 2) * A, oy + (j + 0.5 + v / 2) * A);
        E.push([R() * (1.02 - order) + order * abs(g[0] * u + g[1] * v), i, j, u, v]);
      }
    E.sort((a, b) => a[0] - b[0]);
    const link = new Map(),
      id = (x, y) => x + ',' + y,
      join = (a, b) => {
        link.get(a).add(b);
        link.get(b).add(a);
      },
      cut = (a, b) => {
        link.get(a).delete(b);
        link.get(b).delete(a);
      };
    for (const [i, j] of C.values()) {
      const q = [id(2 * i, 2 * j), id(2 * i + 1, 2 * j), id(2 * i + 1, 2 * j + 1), id(2 * i, 2 * j + 1)];
      q.forEach(k => link.set(k, new Set()));
      q.forEach((k, z) => join(k, q[(z + 1) % 4]));
    }
    const tree = [];
    for (const [, i, j, u, v] of E) {
      const a = find(i + ',' + j),
        b = find(i + u + ',' + (j + v));
      if (a == b) continue;
      par.set(a, b);
      const x = 2 * i,
        y = 2 * j;
      tree.push([
        [i, j],
        [i + u, j + v],
      ]);
      if (u) {
        cut(id(x + 1, y), id(x + 1, y + 1));
        cut(id(x + 2, y), id(x + 2, y + 1));
        join(id(x + 1, y), id(x + 2, y));
        join(id(x + 1, y + 1), id(x + 2, y + 1));
      } else {
        cut(id(x, y + 1), id(x + 1, y + 1));
        cut(id(x, y + 2), id(x + 1, y + 2));
        join(id(x, y + 1), id(x, y + 2));
        join(id(x + 1, y + 1), id(x + 1, y + 2));
      }
    }
    const seen = new Set(),
      out = [],
      at = c => [ox + (c[0] + 0.5) * d, oy + (c[1] + 0.5) * d];
    for (const s of link.keys()) {
      if (seen.has(s)) continue;
      const cells = [];
      let k = s,
        from = null;
      do {
        seen.add(k);
        cells.push(k.split(',').map(Number));
        const n = [...link.get(k)].find(
          z => z != from && (z != s || cells.length > 2) && !(cells.length == 1 && false),
        );
        from = k;
        k = n;
      } while (k != s && k != null && !seen.has(k));
      const P = [],
        n = cells.length;
      cells.forEach((c, i) => {
        const a = at(cells[(i - 1 + n) % n]),
          b = at(c),
          e = at(cells[(i + 1) % n]),
          p = lerp(a, b, 0.5),
          q = lerp(b, e, 0.5);
        if (abs((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0])) < 1e-6) {
          P.push(p);
          return;
        }
        const x = [p[0] + q[0] - b[0], p[1] + q[1] - b[1]];
        for (let z = 0; z < 5; z++) {
          const t = (z * Math.PI) / 10;
          P.push([
            x[0] + (p[0] - x[0]) * Math.cos(t) + (q[0] - x[0]) * Math.sin(t),
            x[1] + (p[1] - x[1]) * Math.cos(t) + (q[1] - x[1]) * Math.sin(t),
          ]);
        }
      });
      out.push({
        pts: P,
        closed: true,
        cells,
        gap: d,
        tree: tree.map(e => e.map(([i, j]) => [ox + (i + 0.5) * A, oy + (j + 0.5) * A])),
      });
    }
    out.sort((a, b) => b.cells.length - a.cells.length);
    return out;
  }

  /* ---------- star patterns: regular tiles side by side, and from the middle of every side two straight rays into each tile (E. H. Hankin, 1925) ---------- */
  const PI = Math.PI,
    Q3 = sqrt(3),
    D12 = 1 / Math.tan(PI / 12),
    hexa = (d, big, up, down, sq, e) => ({
      b: [
        [d, 0],
        [d / 2, (d * Q3) / 2],
      ],
      m: [d / 2, (d * Q3) / 2],
      e,
      t: [
        ...(big ? [[big[0], 0, 0, big[1]]] : []),
        ...(up
          ? [
              [up[0], d / 2, (d * Q3) / 6, up[1]],
              [down[0], 0, d / Q3, down[1]],
            ]
          : []),
        ...(sq
          ? [
              [4, d / 2, 0, 45],
              [4, d / 4, (d * Q3) / 4, 105],
              [4, -d / 4, (d * Q3) / 4, 165],
            ]
          : []),
      ],
    });
  const NETS = {
    // b: the step from one group of tiles to the next, t: sides, middle and first corner of each tile, m: how far apart the mirror lines are, e: length of a side in cells
    sq: {
      b: [
        [1, 0],
        [0, 1],
      ],
      m: [0.5, 0.5],
      e: 1.25,
      t: [[4, 0, 0, 45]],
    },
    basket: {
      b: [
        [sqrt(0.5), sqrt(0.5)],
        [-sqrt(0.5), sqrt(0.5)],
      ],
      m: [sqrt(0.5), sqrt(0.5)],
      e: 1,
      t: [[4, 0, 0, 0]],
    },
    488: {
      b: [
        [1 + sqrt(2), 0],
        [0, 1 + sqrt(2)],
      ],
      m: [0.5 + sqrt(0.5), 0.5 + sqrt(0.5)],
      e: 1.05,
      t: [
        [8, 0, 0, 22.5],
        [4, 0.5 + sqrt(0.5), 0.5 + sqrt(0.5), 0],
      ],
    },
    tri: hexa(1, null, [3, 90], [3, 30], 0, 1.4),
    hex: hexa(Q3, [6, 90], null, null, 0, 1),
    3636: hexa(2, [6, 0], [3, 30], [3, 90], 0, 1.2),
    31212: hexa(D12, [12, 15], [3, 30], [3, 90], 0, 0.85),
    4612: hexa(D12 + 1, [12, 15], [6, 0], [6, 0], 1, 1),
    3464: hexa(1 + Q3, [6, 30], [3, 90], [3, 30], 1, 1.05),
  };
  /* With a motif the straight strands are the threads of a cloth: upright ones and level ones, and its draft says at every crossing which of the two is on top. */
  function stars(L, o = {}) {
    const net = NETS[o.net] || NETS[488],
      c = o.cell || 40,
      th = (clamp(o.angle || 67.5, 20, 85) * PI) / 180,
      loops = L.loops.map(l => l.P.slice(0, -1)),
      none = { strands: [], crossings: [], graph: { V: [], E: [] } },
      dr = o.mot ? M.draft(o) : null,
      odd = dr ? dr.odd : [0, 0];
    if (!loops.length) return none;
    /* where the pattern sits: its middle in the middle of the shape, and in a rectangle a whole number of repeats */
    const spin = o.spin || 0,
      turn = ((o.turn || 0) * PI) / 180,
      rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)],
      boxOf = P => {
        let b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const p of P) b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
        return b;
      };
    const own = (L.P || loops).map(P => P.map(p => rot(p, -spin))),
      B = boxOf(own.flat()),
      bw = B[2] - B[0],
      bh = B[3] - B[1],
      centre = rot([(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], spin),
      a = net.e * c;
    let ax = a,
      ay = a;
    if (!turn && own.length == 1 && abs(areaOf(own[0])) > 0.985 * bw * bh) {
      let best = 0.17;
      const kx = bw / (2 * net.m[0] * a),
        ky = bh / (2 * net.m[1] * a),
        [ox, oy] = odd;
      for (let i = max(1, floor(kx) - 1); i <= kx + 2; i++)
        for (let j = max(1, floor(ky) - 1); j <= ky + 2; j++) {
          const x = bw / ((2 * i + ox) * net.m[0]),
            y = bh / ((2 * j + oy) * net.m[1]),
            q = Math.log(sqrt(x * y) / a) ** 2 + 8 * Math.log(x / y) ** 2;
          if (q < best && abs(Math.log(x / y)) < 0.1) {
            best = q;
            ax = x;
            ay = y;
          }
        }
    }
    const all = spin + turn,
      ca = Math.cos(all),
      sa = Math.sin(all),
      hx = (odd[0] * net.m[0] * ax) / 2,
      hy = (odd[1] * net.m[1] * ay) / 2,
      mid = [centre[0] + hx * ca - hy * sa, centre[1] + hx * sa + hy * ca],
      out = (x, y) => [mid[0] + x * ax * ca - y * ay * sa, mid[1] + x * ax * sa + y * ay * ca],
      back = p => {
        const x = p[0] - mid[0],
          y = p[1] - mid[1];
        return [(x * ca + y * sa) / ax, (-x * sa + y * ca) / ay];
      };
    /* the tiles, and which two share a side */
    const R = boxOf(loops.flat().map(back)),
      far = max(...R.map(abs)) + 3,
      step = min(...net.b.map(v => hypot(...v))) * 0.86,
      N = ceil(far / step),
      tiles = [],
      sides = [],
      at = new Map(),
      T2 = net.t.map(([n, x, y, a0]) => {
        const t = Math.tan(PI / n),
          r = 0.5 / Math.sin(PI / n),
          z = (0.5 * Math.cos(th)) / (t * (Math.cos(th) + t * Math.sin(th)) * Math.cos(PI / n));
        return {
          n,
          x,
          y,
          r: r + 0.01,
          C: Array.from({ length: n }, (_, k) => {
            const g = (a0 * PI) / 180 + (2 * PI * k) / n;
            return [Math.cos(g) * r, Math.sin(g) * r, Math.cos(g) * z, Math.sin(g) * z];
          }),
        };
      });
    for (let i = -N; i <= N; i++)
      for (let j = -N; j <= N; j++)
        for (const t of T2) {
          const x = i * net.b[0][0] + j * net.b[1][0] + t.x,
            y = i * net.b[0][1] + j * net.b[1][1] + t.y;
          if (x < R[0] - t.r || x > R[2] + t.r || y < R[1] - t.r || y > R[3] + t.r) continue;
          const q = { n: t.n, z: t.C.map(v => out(x + v[2], y + v[3])), e: [] },
            id = tiles.push(q) - 1;
          for (let k = 0; k < t.n; k++) {
            const u = t.C[k],
              w = t.C[(k + 1) % t.n],
              mx = x + (u[0] + w[0]) / 2,
              my = y + (u[1] + w[1]) / 2,
              key = round(mx * 500 + 0.2137) * 1e6 + round(my * 500 + 0.2137);
            let e = at.get(key);
            if (e == null) {
              at.set(key, (e = sides.length));
              sides.push({
                m: out(mx, my),
                d: hypot(mx * ax, my * ay),
                a: [x + u[0], y + u[1]],
                b: [x + w[0], y + w[1]],
                two: [],
                s: 0,
              });
            }
            sides[e].two.push([id, k]);
            q.e.push(e);
          }
        }
    /* what is inside: a coarse grid knows it at once for every square the outline does not touch */
    const g = c * 0.6,
      G = new Map(),
      cell = (i, j) => i * 65536 + j,
      isIn = p => {
        let k = false;
        for (const P of loops) if (K.inside(P, p)) k = !k;
        return k;
      };
    for (const P of loops)
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length];
        for (let x = floor(min(p[0], q[0]) / g); x <= floor(max(p[0], q[0]) / g); x++)
          for (let y = floor(min(p[1], q[1]) / g); y <= floor(max(p[1], q[1]) / g); y++) {
            const k = cell(x, y),
              l = G.get(k);
            l ? l.push([p, q]) : G.set(k, [[p, q]]);
          }
      });
    const plain = new Map(),
      within = p => {
        const x = floor(p[0] / g),
          y = floor(p[1] / g),
          k = cell(x, y);
        if (G.has(k)) return isIn(p);
        let v = plain.get(k);
        if (v == null) plain.set(k, (v = isIn([(x + 0.5) * g, (y + 0.5) * g])));
        return v;
      };
    const rim = p => {
      const x = floor(p[0] / g),
        y = floor(p[1] / g);
      let d = g;
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const [u, w] of G.get(cell(x + i, y + j)) || []) {
            const dx = w[0] - u[0],
              dy = w[1] - u[1],
              t = clamp(((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            d = min(d, hypot(u[0] + t * dx - p[0], u[1] + t * dy - p[1]));
          }
      return d;
    }; // distance to the outline, as far as one square
    const cuts = (p, q) => {
      const o = [],
        X = q[0] - p[0],
        Y = q[1] - p[1],
        seen = new Set();
      for (let x = floor(min(p[0], q[0]) / g); x <= floor(max(p[0], q[0]) / g); x++)
        for (let y = floor(min(p[1], q[1]) / g); y <= floor(max(p[1], q[1]) / g); y++)
          for (const s of G.get(cell(x, y)) || []) {
            if (seen.has(s)) continue;
            seen.add(s);
            const dx = s[1][0] - s[0][0],
              dy = s[1][1] - s[0][1],
              k = X * dy - Y * dx;
            if (abs(k) < 1e-9) continue;
            const ex = s[0][0] - p[0],
              ey = s[0][1] - p[1],
              t = (ex * dy - ey * dx) / k,
              u = (ex * Y - ey * X) / k;
            if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) o.push(t);
          }
      return o.sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 1e-6);
    };
    /* crossings that were opened, by hand or at random; sides equally far from the middle open together */
    const here = sides.map((e, i) => i).filter(i => sides[i].two.length == 2 && within(sides[i].m));
    if (o.gaps > 0) {
      const rnd = K.rng((o.seed || 1) * 7919),
        S = new Map();
      for (const i of here) {
        const k = round(sides[i].d / (0.02 * c));
        (S.get(k) || S.set(k, []).get(k)).push(i);
      }
      for (const k of [...S.keys()].sort((a, b) => a - b)) {
        const go = rnd() < o.gaps * 0.6,
          s = rnd() < 0.5 ? 1 : 2;
        if (go) for (const i of S.get(k)) sides[i].s = s;
      }
    }
    for (const w of o.walls || []) {
      let b = -1,
        d = 0.3 * c;
      for (const i of here) {
        const q = hypot(sides[i].m[0] - w.x, sides[i].m[1] - w.y);
        if (q < d) {
          d = q;
          b = i;
        }
      }
      if (b >= 0) sides[b].s = w.s;
    }
    /* follow each strand from tile to tile. In tile t the piece round corner k runs from side k-1 (end 0) to side k (end 1) */
    const first = [];
    let total = 0;
    for (const t of tiles) {
      first.push(total);
      total += t.n;
    }
    const ofArc = new Array(total);
    tiles.forEach((t, i) => {
      for (let k = 0; k < t.n; k++) ofArc[first[i] + k] = [i, k];
    });
    const arcAt = ([t, k], start) => (start ? [first[t] + k, 1] : [first[t] + ((k + 1) % tiles[t].n), 0]),
      next = (arc, end) => {
        const [t, k] = ofArc[arc],
          n = tiles[t].n,
          sd = end ? k : (k - 1 + n) % n,
          e = tiles[t].e[sd],
          E = sides[e],
          me = E.two.findIndex(q => q[0] == t && q[1] == sd),
          it = E.two[1 - me],
          start = !!end;
        return {
          e,
          over: start,
          to: E.s == 1 ? arcAt([t, sd], !start) : !it ? null : arcAt(it, E.s == 2 ? !start : start),
        };
      };
    const tip = (arc, end) => {
      const [t, k] = ofArc[arc],
        n = tiles[t].n,
        sd = end ? k : (k - 1 + n) % n,
        E = sides[tiles[t].e[sd]];
      if (!E.s) return E.m;
      const z = tiles[t].z,
        u = z[k],
        w = z[end ? (k + 1) % n : (k - 1 + n) % n],
        h = 0.24 * c;
      if (E.s == 1) {
        const x = (u[0] + w[0]) / 2 - E.m[0],
          y = (u[1] + w[1]) / 2 - E.m[1],
          l = hypot(x, y) || 1;
        return [E.m[0] + (x / l) * min(h, l * 0.8), E.m[1] + (y / l) * min(h, l * 0.8)];
      }
      const A = out(...E.a),
        B = out(...E.b),
        d = hypot(A[0] - B[0], A[1] - B[1]),
        v = hypot(A[0] - u[0], A[1] - u[1]) < hypot(B[0] - u[0], B[1] - u[1]) ? A : B;
      return [
        E.m[0] + ((v[0] - E.m[0]) / d) * 2 * min(h, d * 0.3),
        E.m[1] + ((v[1] - E.m[1]) / d) * 2 * min(h, d * 0.3),
      ];
    };
    const seen = new Uint8Array(total),
      lines = [];
    for (let s = 0; s < total; s++) {
      if (seen[s]) continue;
      let arc = s,
        end = 0,
        closed = false;
      for (let i = 0; i <= total; i++) {
        const n = next(arc, end);
        if (!n.to) break;
        [arc, end] = n.to;
        end = 1 - end;
        if (arc == s) {
          closed = true;
          break;
        }
      } // back to where it begins
      if (closed) {
        arc = s;
        end = 0;
      }
      const P = [{ p: tip(arc, end), e: -1 }];
      if (closed) {
        const n = next(arc, end);
        P[0] = { p: P[0].p, e: sides[n.e].s ? -1 : n.e, over: n.over };
      }
      for (;;) {
        seen[arc] = 1;
        const [t, k] = ofArc[arc];
        P.push({ p: tiles[t].z[k], e: -1 });
        const n = next(arc, 1 - end);
        P.push({ p: tip(arc, 1 - end), e: sides[n.e].s ? -1 : n.e, over: n.over });
        if (!n.to || seen[n.to[0]]) break;
        [arc, end] = n.to;
      }
      let level = false;
      if (dr) {
        const u = back(P[0].p),
          v = back(P[P.length - 1].p),
          sx = net.m[0],
          sy = net.m[1];
        level = abs(u[0] - v[0]) > abs(u[1] - v[1]);
        for (const q of P)
          if (q.e >= 0) {
            const { a, b } = sides[q.e];
            q.over = dr.up((a[0] + b[0]) / 2 / sx + odd[0] / 2, (a[1] + b[1]) / 2 / sy + odd[1] / 2) != level;
          }
      }
      lines.push({ P, closed, level });
    }
    /* keep what is inside the outline */
    const parts = [];
    for (const { P, closed, level } of lines) {
      const Q = [],
        keep = [];
      for (let i = 1; i < P.length; i++) {
        const p = P[i - 1],
          q = P[i],
          t = [0, ...cuts(p.p, q.p), 1];
        for (let j = 1; j < t.length; j++) {
          Q.push(t[j - 1] ? { p: lerp(p.p, q.p, t[j - 1]), e: -1 } : p);
          keep.push(within(lerp(p.p, q.p, (t[j - 1] + t[j]) / 2)));
        }
      }
      const on = q => q.e >= 0 && rim(q.p) < 0.03 * c;
      if (!keep.some(Boolean)) continue;
      const way_ = { Q, keep, closed };
      if (closed && keep.every(Boolean) && !Q.some(on)) {
        parts.push({ P: [...Q, Q[0]], open: false, level });
        continue;
      }
      if (!closed) {
        Q.push(P[P.length - 1]);
        keep.push(false);
      }
      const m = Q.length,
        z = !closed ? m - 1 : keep.includes(false) ? keep.indexOf(false) : (Q.findIndex(on) - 1 + m) % m;
      let run = null,
        i0 = 0;
      const done = j => {
        parts.push({ P: run, open: true, way: way_, i0, i1: j, level });
        run = null;
      };
      for (let i = 1; i <= m + (closed && !keep.includes(false) ? 1 : 0); i++) {
        const j = (z + i) % m;
        if (i > m) {
          done(j);
          break;
        }
        if (keep[j]) {
          if (run && on(Q[j])) done(j);
          if (!run) {
            run = [Q[j]];
            i0 = j;
          }
          run.push(Q[(j + 1) % m]);
        } else if (run) done(j);
      }
    }
    const crossings = [],
      num = new Map(),
      use = new Map(),
      way = e => {
        const A = out(...sides[e].a),
          B = out(...sides[e].b),
          l = dist(A, B);
        return [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
      },
      mine = (q, k) => q.e >= 0 && num.has(q.e) && use.get(q.e)[q.over] == k,
      stub = 0.28 * c + (0.26 * c) / abs(Math.sin(2 * th)),
      hidden = Q => {
        let l = 0;
        for (let i = 1; i < Q.length; i++) {
          const d = dist(Q[i].p, Q[i - 1].p),
            n = ceil(d / (0.06 * c));
          for (let j = 0; j < n; j++) if (rim(lerp(Q[i - 1].p, Q[i].p, j / n)) > 0.2 * c) return l + (d * j) / n;
          l += d;
        }
        return l;
      }; // hidden: how much of a strand's end lies under the frame
    const reach = P => {
        let d = 0;
        for (let i = 1; i < P.length; i++) d = max(d, rim(P[i].p), rim(lerp(P[i].p, P[i - 1].p, 0.5)));
        return d;
      },
      long = P => {
        let l = 0;
        for (let i = 1; i < P.length; i++) l += dist(P[i].p, P[i - 1].p);
        return l;
      };
    let good = parts.filter(
      ({ P, open }) =>
        !open || (reach(P) > 0.25 * c && long(P) > 0.3 * c) || P.some((q, i) => i && i < P.length - 1 && q.e >= 0),
    );
    for (const s of good) {
      s.l = long(s.P);
      s.d = s.open ? reach(s.P) : Infinity;
    }
    const meet = () => {
      use.clear();
      num.clear();
      crossings.length = 0;
      good.forEach(({ P, open, first, last }, k) =>
        P.forEach((q, i) => {
          if (q.e < 0 || (i == P.length - 1 && !last) || (open && !i && !first)) return;
          const u = use.get(q.e) || use.set(q.e, {}).get(q.e);
          u[q.over] = k;
        }),
      );
      for (const [e, u] of use)
        if (u.true != null && u.false != null) {
          num.set(e, crossings.length);
          crossings.push({ p: sides[e].m, sin: abs(Math.sin(2 * th)) });
        }
    };
    meet();
    for (let g = 0; g < 6; g++) {
      const at = good.map((s, k) => s.P.filter(q => mine(q, k)).map(q => q.e)),
        n = good.length;
      good = good.filter(
        (s, k) =>
          s.d > 0.21 * c ||
          !at[k].every(e => {
            const u = use.get(e),
              l = at[u.true == k ? u.false : u.true];
            return l[0] == e || l[l.length - 1] == e;
          }),
      );
      if (good.length == n) break;
      meet();
    } // a piece that never comes out from under the frame is left out, unless others would then miss a crossing half way
    good.forEach((s, k) => {
      if (s.open)
        for (const back of [false, true]) {
          const Q = back ? s.P.slice().reverse() : s.P;
          let l = -hidden(Q);
          for (let i = 1; i < Q.length - 1; i++) {
            l += dist(Q[i].p, Q[i - 1].p);
            if (l > stub) break;
            if (!mine(Q[i], k)) continue;
            if (!Q[i].over) {
              Q.splice(0, i);
              s[back ? 'last' : 'first'] = true;
            }
            break;
          }
          s.P = back ? Q.reverse() : Q;
        }
    });
    meet(); // an end that would only show as a crumb beside the frame stops under the strand it has just gone under
    /* two strands that would meet under the frame or just behind it both go on to that place, and one goes over the other there as well */
    const near = 0.42 * c,
      tail = 0.22 * c,
      tips = new Map(),
      behind = new Set();
    good.forEach((s, k) => {
      if (s.open)
        for (const d of [-1, 1]) {
          if (d < 0 ? s.first : s.last) continue;
          const { Q, keep, closed } = s.way,
            m = Q.length,
            path = [],
            step = i => (closed ? (i + m) % m : i);
          let i = d < 0 ? s.i0 : s.i1;
          for (let g = 0; g < 9; g++) {
            const q = Q[i];
            path.push(q);
            if (q.e >= 0) {
              if (rim(q.p) < near) {
                const w = Q[step(i + d)],
                  l = w ? dist(q.p, w.p) : 0;
                (tips.get(q.e) || tips.set(q.e, []).get(q.e)).push({
                  k,
                  d,
                  over: q.over,
                  path,
                  end: w && { p: lerp(q.p, w.p, min(1, tail / (l || 1))), e: -1 },
                });
              }
              break;
            }
            const j = step(d > 0 ? i : i - 1),
              n = step(i + d);
            if (j < 0 || n < 0 || n >= m || keep[j]) break;
            i = n;
          }
        }
    });
    good.forEach((s, k) => {
      s.P = s.P.map(q => (mine(q, k) ? { ...q, done: true } : q));
      s.out = [0, 0];
    });
    const joined = good.map((_, k) => k),
      who = k => {
        while (joined[k] != k) k = joined[k];
        return k;
      },
      wish = t => {
        const P = good[who(t.k)].P,
          q = (t.d < 0 ? P : P.slice().reverse()).find(q => q.done);
        return q ? !q.over : null;
      }; // over or under, so that it stays in turn along the strand
    for (const [e, L] of tips) {
      let A = L.filter(t => t.over),
        B = L.filter(t => !t.over);
      const suits = (A, B, up) => A.every(t => wish(t) !== !up) && B.every(t => wish(t) !== up),
        pick = (A, B) => (suits(A, B, true) ? true : suits(A, B, false) ? false : null);
      if (!A.length || !B.length) continue;
      let up = dr ? true : pick(A, B);
      for (const a of A)
        for (const b of B)
          if (up == null) {
            up = pick([a], [b]);
            if (up != null) {
              A = [a];
              B = [b];
            }
          }
      if (up == null) continue;
      behind.add(e);
      for (const [T, over] of [
        [A, up],
        [B, !up],
      ]) {
        const x = T.find(t => t.d > 0),
          y = T.find(t => t.d < 0),
          t = x || y,
          node = { ...t.path[t.path.length - 1], over, done: true },
          s = good[who(t.k)];
        if (x && y) {
          const z = good[who(y.k)],
            F = s.P.slice();
          if (x.path.length == 1) F.pop();
          const G = z == s ? F : z.P.slice();
          if (y.path.length == 1) G.shift();
          s.P = [...F, ...x.path.slice(1, -1), node, ...y.path.slice(1, -1).reverse(), ...(z == s ? [F[0]] : G)];
          if (z == s) s.open = false;
          else {
            s.last = z.last;
            s.out[1] = z.out[1];
            s.l += z.l;
            s.d = max(s.d, z.d);
            z.gone = true;
            joined[who(y.k)] = who(x.k);
          }
          continue;
        } // it only looks out for a moment: one strand, not two
        const F = t.d < 0 ? s.P.slice().reverse() : s.P.slice();
        if (t.path.length == 1) F.pop();
        const add = [...t.path.slice(1, -1), node, ...(t.end ? [t.end] : [])];
        let l = 0,
          p = t.path[0].p;
        for (const q of add) {
          l += dist(p, q.p);
          p = q.p;
        }
        s.out[t.d < 0 ? 0 : 1] = l;
        F.push(...add);
        s.P = t.d < 0 ? F.reverse() : F;
      }
    }
    good = good.filter(s => !s.gone);
    meet();
    for (const e of behind) if (num.has(e)) crossings[num.get(e)].out = true;
    const strand = (P, bez, more) => {
      const cum = [0];
      for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist(P[i], P[i - 1]));
      return { pts: P, cum, len: cum[cum.length - 1], passes: [], bez, ...more };
    };
    const strands = good.map(({ P, open, out: off, level }, k) => {
      const pts = [P[0].p],
        bez = [],
        ps = [];
      const pass = (q, i, b) => {
        if (mine(q, k)) ps.push({ x: num.get(q.e), over: q.over, i, b });
      };
      pass(P[0], 0, 0);
      for (let i = 1; i < P.length; i++) {
        const p = P[i - 1].p,
          q = P[i].p,
          n = max(1, ceil(dist(p, q) / (0.08 * c)));
        for (let j = 1; j <= n; j++) pts.push(j == n ? q : lerp(p, q, j / n));
        bez.push([p, lerp(p, q, 1 / 3), lerp(p, q, 2 / 3), q]);
        if (open || i < P.length - 1) pass(P[i], pts.length - 1, bez.length);
      }
      const s = strand(pts, bez, { open, ...(dr ? { cloth: level ? 1 : 0 } : {}) });
      for (const z of ps) {
        z.s = s.cum[z.i];
        crossings[z.x][z.over ? 'over' : 'under'] = { k, s: z.s };
      }
      s.passes = ps;
      if (open && off[0] + off[1]) s.seen = [off[0], s.len - off[1]];
      return s;
    }); // seen: the part that lies within the outline
    const size = k => round(good[k].l / (0.05 * c)),
      sizes = [...new Set(strands.map((_, k) => size(k)))].sort((x, y) => y - x);
    strands.forEach((s, k) => (s.ci = dr ? s.cloth : 1 + sizes.indexOf(size(k))));
    for (const P of loops)
      strands.push(
        strand([...P, P[0]], K.smooth(P, new Set(), c).bz, {
          open: false,
          top: true,
          ci: 0,
          ...(dr ? { cloth: 2 } : {}),
        }),
      ); // equal pieces get equal colours; the frame lies on all of them
    const V = [],
      E = [],
      vs = new Map(),
      vert = q => {
        const k = round(q[0] * 500 + 0.2137) * 1e6 + round(q[1] * 500 + 0.2137);
        let i = vs.get(k);
        if (i == null) {
          vs.set(k, (i = V.length));
          V.push(out(...q));
        }
        return i;
      };
    const stop = (q, m) => {
      const p = out(...q);
      if (within(p)) return vert(q);
      const t = cuts(m, p)[0];
      return V.push(t ? lerp(m, p, t) : p) - 1;
    };
    for (const i of here) {
      const e = sides[i],
        T = way(i);
      E.push({
        a: stop(e.a, e.m),
        b: stop(e.b, e.m),
        m: e.m,
        s: e.s,
        T,
        l: dist(out(...e.a), out(...e.b)),
        inner: true,
        star: true,
      });
    }
    return {
      strands,
      crossings,
      graph: { V, E },
      ...(dr ? { dense: min(net.m[0] * ax, net.m[1] * ay), mid: centre, step: [net.m[0] * ax, net.m[1] * ay] } : {}),
      join: 'miter',
      fitted: ax != a,
      fit: min(
        ...net.t.map(
          ([n]) =>
            (0.5 * min(ax, ay)) /
            (Math.cos(th) + Math.sin(th) * Math.tan(PI / n)) /
            (1 / Math.sin(2 * th) + abs(1 / Math.tan(2 * th) + Math.tan(th - PI / n))),
        ),
      ),
    };
  }

  const F = { fermat, maze, stars, NETS, field, levels, relax, knots };
  if (typeof module != 'undefined' && module.exports) module.exports = F;
  else root.Fills = F;
})(typeof globalThis != 'undefined' ? globalThis : this);
