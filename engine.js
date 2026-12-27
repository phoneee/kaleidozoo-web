/* Knot engine: any drawing -> planar graph -> interlaced strands.
   One rule makes every result a real alternating knot: each edge of a planar graph
   carries exactly one crossing (the medial graph).  So the work is to turn what was
   drawn into a well-shaped planar graph:
     a line of n strands = a ladder of n/2 rails joined by rungs that follows the line
     a filled shape      = a mesh whose border vertices sit on the outline
     where lines meet    = their rails are cut into one another, so strands run through */
(function (root) {
  'use strict';
  const TAU = 2 * Math.PI,
    { min, max, abs, round, floor, ceil, cos, sin, tan, atan2, PI, sqrt, hypot } = Math;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
  const unit = v => {
    const l = hypot(v[0], v[1]) || 1;
    return [v[0] / l, v[1] / l];
  };
  const left = d => [-d[1], d[0]];
  const turn = a => {
    a %= TAU;
    return a < 0 ? a + TAU : a;
  }; // 0..2pi
  const dev = a => abs(turn(a + PI) - PI); // distance of an angle from 0
  const add = (p, d, k = 1) => [p[0] + d[0] * k, p[1] + d[1] * k];
  function rng(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- curves: control points [x, y, 1 if corner] -> dense polyline ---------- */
  function bez(p0, p1, p2, p3) {
    // centripetal Catmull-Rom span as a cubic
    const d1 = sqrt(dist(p0, p1)),
      d2 = sqrt(dist(p1, p2)),
      d3 = sqrt(dist(p2, p3));
    let b1 = p1,
      b2 = p2;
    if (d1 > 1e-6)
      b1 = [0, 1].map(
        k => (d1 * d1 * p2[k] - d2 * d2 * p0[k] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[k]) / (3 * d1 * (d1 + d2)),
      );
    if (d3 > 1e-6)
      b2 = [0, 1].map(
        k => (d3 * d3 * p1[k] - d2 * d2 * p3[k] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[k]) / (3 * d3 * (d3 + d2)),
      );
    return [p1, b1, b2, p2];
  }
  const at3 = (b, t) => {
    const u = 1 - t,
      A = u * u * u,
      B = 3 * u * u * t,
      D = 3 * u * t * t,
      E = t * t * t;
    return [
      A * b[0][0] + B * b[1][0] + D * b[2][0] + E * b[3][0],
      A * b[0][1] + B * b[1][1] + D * b[2][1] + E * b[3][1],
    ];
  };
  class Curve {
    constructor(P, closed, corners) {
      // P without a repeated last point
      this.closed = closed;
      this.P = closed ? [...P, P[0]] : P;
      const L = (this.L = [0]);
      for (let i = 1; i < this.P.length; i++) L.push(L[i - 1] + dist(this.P[i], this.P[i - 1]));
      this.W = L[L.length - 1];
      this.corners = (corners || []).map(i => L[i]);
    }
    seg(s) {
      const L = this.L;
      let a = 0,
        b = L.length - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        if (L[m] <= s) a = m;
        else b = m;
      }
      return a;
    }
    at(s) {
      if (this.closed) {
        s %= this.W;
        if (s < 0) s += this.W;
      } else s = clamp(s, 0, this.W);
      const i = this.seg(s);
      return lerp(this.P[i], this.P[i + 1] || this.P[i], (s - this.L[i]) / (this.L[i + 1] - this.L[i] || 1));
    }
    dir(s, w) {
      return unit([0, 1].map(k => this.at(s + w)[k] - this.at(s - w)[k]));
    }
  }
  function curve(o, h) {
    const p = [],
      src = [],
      from = [];
    (o.pts || []).forEach((q, i) => {
      if (Number.isFinite(q[0]) && Number.isFinite(q[1]) && (!p.length || dist(q, p[p.length - 1]) > 0.01)) {
        p.push(q);
        src.push(i);
      }
    });
    let cl = !!o.closed;
    if (cl && p.length > 1 && dist(p[0], p[p.length - 1]) < 0.01) p.pop();
    if (cl && p.length < 3) cl = false;
    if (p.length < 2) return null;
    const n = p.length,
      P = [],
      K = [],
      push = (b, last) => {
        const k = max(1, ceil((dist(b[0], b[1]) + dist(b[1], b[2]) + dist(b[2], b[3])) / h));
        for (let j = 0; j < k + (last ? 1 : 0); j++) P.push(at3(b, j / k));
      };
    const cor = i => !!p[((i % n) + n) % n][2];
    const spans = cl ? n : n - 1;
    for (let i = 0; i < spans; i++) {
      from.push(P.length);
      const a = p[i],
        b = p[(i + 1) % n],
        sa = (!cl && i == 0) || cor(i),
        sb = (!cl && i == spans - 1) || cor(i + 1);
      if (cor(i)) K.push(P.length);
      if (sa && sb) {
        const q = [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];
        push(q, !cl && i == spans - 1);
        continue;
      }
      const z = p[(i - 1 + n) % n],
        y = p[(i + 2) % n];
      const e0 = sa ? add(a, [a[0] - b[0], a[1] - b[1]], 0.5) : z,
        e1 = sb ? add(b, [b[0] - a[0], b[1] - a[1]], 0.5) : y;
      push(bez(e0, a, b, e1), !cl && i == spans - 1);
    }
    return Object.assign(new Curve(P, cl, cl ? K : K.filter(i => i > 0 && i < P.length - 1)), { from, src }); // from[i]: where the piece after point src[i] begins
  }
  const outline = o => {
    const c = curve(o, 5);
    return c ? (c.closed ? c.P.slice(0, -1) : c.P) : [];
  };
  function inside(P, p) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i],
        b = P[j];
      if (a[1] > p[1] != b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function segDist(p, a, b) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      l = x * x + y * y,
      t = l ? clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l, 0, 1) : 0;
    return [hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y), t];
  }
  function distTo(P, p, closed) {
    let d = Infinity;
    const n = P.length, end = closed && n > 1 ? n + 1 : n;
    for (let i = 1; i < end; i++) {
      const a = P[i - 1], b = P[i === n ? 0 : i],
        x = b[0] - a[0], y = b[1] - a[1],
        u = p[0] - a[0], v = p[1] - a[1],
        l = x * x + y * y,
        t = l ? clamp((u * x + v * y) / l, 0, 1) : 0,
        dx = u - t * x, dy = v - t * y;
      // Either residual alone bounds the distance. Keep hypot for candidates
      // so ties and nearly coincident edges round just as they do in segDist.
      if (abs(dx) >= d || abs(dy) >= d) continue;
      d = min(d, hypot(dx, dy));
      if (d === 0) break;
    }
    return d;
  }
  const areaOf = P => {
    let s = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    return s / 2;
  };
  function hit(a, b, c, d) {
    // proper crossing of two segments -> [t, u]
    const rx = b[0] - a[0],
      ry = b[1] - a[1],
      sx = d[0] - c[0],
      sy = d[1] - c[1],
      q = rx * sy - ry * sx;
    if (abs(q) < 1e-9) return null;
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / q,
      u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / q;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
  }
  class Hash {
    // things by place
    constructor(s) {
      this.s = s;
      this.m = new Map();
    }
    box(a, b, f) {
      const s = this.s,
        x0 = floor(min(a[0], b[0]) / s),
        x1 = floor(max(a[0], b[0]) / s),
        y0 = floor(min(a[1], b[1]) / s),
        y1 = floor(max(a[1], b[1]) / s);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) f((x * 73856093) ^ (y * 19349663));
    }
    put(a, b, v) {
      this.box(a, b, k => {
        const l = this.m.get(k);
        l ? l.push(v) : this.m.set(k, [v]);
      });
    }
    near(a, b) {
      const o = new Set();
      this.box(a, b, k => {
        const l = this.m.get(k);
        if (l) for (const v of l) o.add(v);
      });
      return o;
    }
  }

  /* ---------- how far every place is from the outline: + inside, - outside ---------- */
  function field(polys, holes, h, soft) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const P of polys)
      for (const p of P) {
        x0 = min(x0, p[0]);
        y0 = min(y0, p[1]);
        x1 = max(x1, p[0]);
        y1 = max(y1, p[1]);
      }
    const pad = 5;
    x0 -= pad * h;
    y0 -= pad * h;
    const nx = ceil((x1 - x0) / h) + pad + 1,
      ny = ceil((y1 - y0) / h) + pad + 1,
      inn = new Uint8Array(nx * ny);
    const mark = (P, v) => {
      for (let j = 0; j < ny; j++) {
        const y = y0 + j * h + 1e-7,
          X = [];
        for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
          const a = P[i],
            b = P[k];
          if (a[1] > y != b[1] > y) X.push(((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]);
        }
        X.sort((a, b) => a - b);
        for (let q = 0; q + 1 < X.length; q += 2)
          for (let i = max(0, ceil((X[q] - x0) / h)); i <= min(nx - 1, floor((X[q + 1] - x0) / h)); i++)
            inn[j * nx + i] = v;
      }
    };
    polys.forEach(P => mark(P, 1));
    holes.forEach(P => mark(P, 0));
    const has = p => polys.some(P => inside(P, p)) && !holes.some(P => inside(P, p)),
      S = [];
    for (const P of [...polys, ...holes])
      for (let i = 0; i < P.length; i++) {
        const a = P[i],
          b = P[(i + 1) % P.length],
          l = dist(a, b);
        if (l < 1e-9) continue;
        if (polys.length + holes.length > 1) {
          const m = lerp(a, b, 0.5),
            n = [((a[1] - b[1]) / l) * h * 0.02, ((b[0] - a[0]) / l) * h * 0.02];
          if (has([m[0] + n[0], m[1] + n[1]]) == has([m[0] - n[0], m[1] - n[1]])) continue;
        }
        S.push([a[0], a[1], b[0] - a[0], b[1] - a[1], l * l]);
      }
    const D = new Float64Array(nx * ny).fill(Infinity),
      N = new Int32Array(nx * ny).fill(-1),
      at = (s, x, y) => {
        const q = S[s],
          u = x - q[0],
          v = y - q[1],
          t = clamp((u * q[2] + v * q[3]) / q[4], 0, 1);
        return hypot(u - t * q[2], v - t * q[3]);
      },
      ask = (k, s, x, y) => {
        if (s < 0) return;
        const d = at(s, x, y);
        if (d < D[k]) {
          D[k] = d;
          N[k] = s;
        }
      };
    S.forEach((q, s) => {
      const n = max(1, ceil(sqrt(q[4]) / h));
      for (let t = 0; t <= n; t++) {
        const i = round((q[0] + (q[2] * t) / n - x0) / h),
          j = round((q[1] + (q[3] * t) / n - y0) / h);
        for (let a = -1; a < 2; a++)
          for (let b = -1; b < 2; b++)
            if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < ny)
              ask((j + b) * nx + i + a, s, x0 + (i + a) * h, y0 + (j + b) * h);
      }
    });
    for (let g = 0; g < 2; g++) {
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i,
            x = x0 + i * h,
            y = y0 + j * h;
          if (i) ask(k, N[k - 1], x, y);
          if (j) {
            ask(k, N[k - nx], x, y);
            if (i) ask(k, N[k - nx - 1], x, y);
            if (i < nx - 1) ask(k, N[k - nx + 1], x, y);
          }
        }
      for (let j = ny - 1; j >= 0; j--)
        for (let i = nx - 1; i >= 0; i--) {
          const k = j * nx + i,
            x = x0 + i * h,
            y = y0 + j * h;
          if (i < nx - 1) ask(k, N[k + 1], x, y);
          if (j < ny - 1) {
            ask(k, N[k + nx], x, y);
            if (i) ask(k, N[k + nx - 1], x, y);
            if (i < nx - 1) ask(k, N[k + nx + 1], x, y);
          }
        }
    }
    for (let k = 0; k < D.length; k++) if (!inn[k]) D[k] = -D[k];
    let E = D;
    if (soft > 0.3) {
      const r = ceil(soft * 2.5),
        w = Array.from({ length: r + 1 }, (_, i) => Math.exp((-i * i) / (2 * soft * soft))),
        T = new Float64Array(D.length);
      E = new Float64Array(D.length);
      const sum = w.reduce((s, x, i) => s + x * (i ? 2 : 1), 0);
      for (const [A, B, dx] of [
        [D, T, 1],
        [T, E, nx],
      ])
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const k = j * nx + i,
              c = dx == 1 ? i : j,
              n = dx == 1 ? nx : ny;
            let s = A[k] * w[0];
            for (let q = 1; q <= r; q++)
              s += w[q] * (A[k + (min(n - 1, c + q) - c) * dx] + A[k - (c - max(0, c - q)) * dx]);
            B[k] = s / sum;
          }
    }
    const read = (A, x, y) => {
      const u = clamp((x - x0) / h, 0, nx - 1.001),
        v = clamp((y - y0) / h, 0, ny - 1.001),
        i = floor(u),
        j = floor(v),
        a = u - i,
        b = v - j,
        k = j * nx + i;
      return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + nx] * (1 - a) + A[k + nx + 1] * a) * b;
    };
    return {
      x0,
      y0,
      nx,
      ny,
      h,
      D: E,
      raw: D,
      has,
      near: (x, y) => read(D, x, y),
      slope: (x, y) => {
        const e = h * 0.7,
          a = read(D, x + e, y) - read(D, x - e, y),
          b = read(D, x, y + e) - read(D, x, y - e),
          l = hypot(a, b) || 1;
        return [a / l, b / l];
      },
    };
  }
  function levels(f, t) {
    // closed curves where the field equals t
    const { D, nx, ny, x0, y0, h } = f,
      next = new Map(),
      pos = new Map(),
      E = (i, j, s) => (j * nx + i) * 2 + s,
      P = (k, i, j, s) => {
        if (!pos.has(k)) {
          const a = D[j * nx + i],
            b = D[s ? (j + 1) * nx + i : j * nx + i + 1],
            u = clamp((t - a) / (b - a || 1e-12), 0.001, 0.999);
          pos.set(k, s ? [x0 + i * h, y0 + (j + u) * h] : [x0 + (i + u) * h, y0 + j * h]);
        }
        return k;
      };
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = D[j * nx + i] > t,
          b = D[j * nx + i + 1] > t,
          c = D[(j + 1) * nx + i + 1] > t,
          d = D[(j + 1) * nx + i] > t,
          m = a + 2 * b + 4 * c + 8 * d;
        if (!m || m == 15) continue;
        const T = () => P(E(i, j, 0), i, j, 0),
          R = () => P(E(i + 1, j, 1), i + 1, j, 1),
          B = () => P(E(i, j + 1, 0), i, j + 1, 0),
          L = () => P(E(i, j, 1), i, j, 1),
          go = (p, q) => next.set(p, q);
        if (m == 1) go(L(), T());
        else if (m == 2) go(T(), R());
        else if (m == 3) go(L(), R());
        else if (m == 4) go(R(), B());
        else if (m == 6) go(T(), B());
        else if (m == 7) go(L(), B());
        else if (m == 8) go(B(), L());
        else if (m == 9) go(B(), T());
        else if (m == 11) go(B(), R());
        else if (m == 12) go(R(), L());
        else if (m == 13) go(R(), T());
        else if (m == 14) go(T(), L());
        else {
          const mid = (D[j * nx + i] + D[j * nx + i + 1] + D[(j + 1) * nx + i + 1] + D[(j + 1) * nx + i]) / 4 > t;
          if (m == 5) {
            if (mid) {
              go(L(), B());
              go(R(), T());
            } else {
              go(L(), T());
              go(R(), B());
            }
          } else if (mid) {
            go(T(), L());
            go(B(), R());
          } else {
            go(T(), R());
            go(B(), L());
          }
        }
      }
    const out = [];
    while (next.size) {
      const s = next.keys().next().value,
        l = [];
      let k = s;
      do {
        l.push(pos.get(k));
        const n = next.get(k);
        next.delete(k);
        k = n;
      } while (k != s && k != null && next.has(k));
      if (l.length > 3) out.push(l);
    }
    return out;
  }

  /* ---------- a freehand stroke -> few control points, corners kept ---------- */
  function fit(raw) {
    let P = [];
    for (const q of raw) if (!P.length || dist(q, P[P.length - 1]) > 0.8) P.push([q[0], q[1]]);
    if (P.length < 3) return { pts: P, closed: false };
    const c0 = new Curve(P, false),
      n0 = max(8, round(c0.W / 3));
    P = Array.from({ length: n0 + 1 }, (_, i) => c0.at((c0.W * i) / n0));
    const gap = dist(P[0], P[n0]),
      closed = c0.W > 90 && gap < max(18, 0.11 * c0.W);
    if (closed) {
      const g = [P[0][0] - P[n0][0], P[0][1] - P[n0][1]];
      P = P.map((p, i) => add(p, g, i / n0 - 0.5));
      P.pop();
    }
    const n = P.length,
      w = 6,
      T = P.map((p, i) => {
        if (!closed && (i < w || i >= n - w)) return 0;
        const a = P[(i - w + n) % n],
          b = P[(i + w) % n];
        return dev(atan2(b[1] - p[1], b[0] - p[0]) - atan2(p[1] - a[1], p[0] - a[0]));
      });
    const K = [];
    for (let i = 0; i < n; i++) {
      if (T[i] < 0.92) continue;
      let top = true;
      for (let j = -w; j <= w && top; j++) {
        const k = closed ? (i + j + n) % n : i + j;
        if (k >= 0 && k < n && (T[k] > T[i] || (T[k] == T[i] && j < 0))) top = false;
      }
      if (top) K.push(i);
    }
    const smooth = (Q, cyc) => {
      for (let r = 0; r < 14; r++)
        Q = Q.map((p, i) => {
          if (!cyc && (i == 0 || i == Q.length - 1)) return p;
          const a = Q[(i - 1 + Q.length) % Q.length],
            b = Q[(i + 1) % Q.length];
          return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
        });
      return Q;
    };
    const take = (Q, cyc) => {
      const c = new Curve(Q, cyc),
        m = max(cyc ? 8 : 1, round(c.W / 34));
      return Array.from({ length: m + (cyc ? 0 : 1) }, (_, i) => c.at((c.W * i) / m));
    };
    if (closed && !K.length) return { pts: take(smooth(P, true), true), closed };
    const cut = closed ? K : [0, ...K, n - 1],
      out = [];
    for (let i = 0; i < cut.length - (closed ? 0 : 1); i++) {
      const a = cut[i],
        b = cut[(i + 1) % cut.length],
        Q = [];
      for (let j = a; ; j = (j + 1) % n) {
        Q.push(P[j]);
        if (j == b && Q.length > 1) break;
      }
      const R = take(smooth(Q, false), false);
      R.pop();
      if (closed || i > 0) R[0] = [...R[0], 1];
      out.push(...R);
    }
    if (!closed) out.push(P[n - 1]);
    return { pts: out, closed };
  }

  /* ---------- graph under construction ---------- */
  class Net {
    constructor(c) {
      this.c = c;
      this.V = [];
      this.E = [];
      this.par = [];
    }
    v(p) {
      this.V.push(p);
      this.par.push(this.V.length - 1);
      return this.V.length - 1;
    }
    e(a, b) {
      if (a != b && a != null && b != null) this.E.push([a, b]);
    }
    chain(I) {
      for (let i = 1; i < I.length; i++) this.e(I[i - 1], I[i]);
    }
  }

  /* ---------- filled shapes ---------- */
  class Zone {
    // is a point in this outline, or near it? squares the outline does not come near know the answer for all their points
    constructor(P, d, g) {
      const n = P.length,
        b = (this.b = [Infinity, Infinity, -Infinity, -Infinity]);
      for (const p of P) {
        if (p[0] < b[0]) b[0] = p[0];
        if (p[1] < b[1]) b[1] = p[1];
        if (p[0] > b[2]) b[2] = p[0];
        if (p[1] > b[3]) b[3] = p[1];
      }
      b[0] -= d;
      b[1] -= d;
      b[2] += d;
      b[3] += d;
      this.P = P;
      this.d = d;
      this.g = g;
      const nx = (this.nx = floor((b[2] - b[0]) / g) + 1),
        ny = floor((b[3] - b[1]) / g) + 1;
      this.m = new Map();
      this.s = new Int8Array(nx * ny);
      this.rows = Array.from({ length: ny }, () => []); // s: 0 not asked yet, 1 inside, 2 outside, 3 the outline comes near
      for (let i = 0; i < n; i++) {
        const p = P[i],
          q = P[(i + 1) % n],
          x0 = max(0, floor((min(p[0], q[0]) - d - b[0]) / g)),
          x1 = min(nx - 1, floor((max(p[0], q[0]) + d - b[0]) / g)),
          y0 = max(0, floor((min(p[1], q[1]) - d - b[1]) / g)),
          y1 = min(ny - 1, floor((max(p[1], q[1]) + d - b[1]) / g));
        for (let y = y0; y <= y1; y++) {
          this.rows[y].push(i);
          for (let x = x0; x <= x1; x++) {
            const k = y * nx + x,
              l = this.m.get(k);
            if (l) l.push(i);
            else {
              this.m.set(k, [i]);
              this.s[k] = 3;
            }
          }
        }
      }
    }
    far(p) {
      const b = this.b;
      return p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3];
    }
    odd(x, y, row) {
      const P = this.P,
        L = this.rows[row],
        n = P.length;
      let c = false;
      for (let k = 0; k < L.length; k++) {
        const a = P[L[k]],
          b = P[L[k] + 1 == n ? 0 : L[k] + 1];
        if (a[1] > y != b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    }
    has(p) {
      if (this.far(p)) return false;
      const x = p[0],
        y = p[1],
        r = floor((y - this.b[1]) / this.g),
        k = r * this.nx + floor((x - this.b[0]) / this.g),
        v = this.s[k];
      if (v == 1) return true;
      if (v == 2) return false;
      const c = this.odd(x, y, r);
      if (!v) this.s[k] = c ? 1 : 2;
      return c;
    }
    by(p) {
      if (this.far(p)) return false;
      const l = this.m.get(floor((p[1] - this.b[1]) / this.g) * this.nx + floor((p[0] - this.b[0]) / this.g));
      if (!l) return false;
      const P = this.P,
        n = P.length,
        d = this.d * this.d;
      for (let k = 0; k < l.length; k++) {
        const a = P[l[k]],
          b = P[l[k] + 1 == n ? 0 : l[k] + 1],
          x = b[0] - a[0],
          y = b[1] - a[1],
          u = p[0] - a[0],
          v = p[1] - a[1],
          q = x * x + y * y,
          t = q ? clamp((u * x + v * y) / q, 0, 1) : 0,
          e = u - t * x,
          f = v - t * y;
        if (e * e + f * f < d) return true;
      }
      return false;
    }
  }
  class Body {
    // a shape with everything that was taken out of it: P.in are openings of its own, P.cuts what an eraser went over
    constructor(P, d, g) {
      const z = q => new Zone(q, d, g);
      this.P = P;
      this.Z = [P, ...P.in].map(z);
      this.C = P.cuts.map(L => L.map(z));
    }
    has(p) {
      const Z = this.Z;
      let k = Z[0].has(p);
      for (let i = 1; i < Z.length; i++) if (Z[i].has(p)) k = !k;
      if (!k || !this.C.length) return k;
      return !this.C.some(L => {
        let q = false;
        for (const z of L) if (z.has(p)) q = !q;
        return q;
      });
    }
    near(p) {
      return (
        !this.Z[0].far(p) &&
        (this.has(p) || this.Z.some(z => z.by(p)) || this.C.some(L => L.some(z => z.by(p) && this.body(p))))
      );
    }
    body(p) {
      let k = false;
      for (const z of this.Z) if (z.has(p)) k = !k;
      return k;
    }
  }
  const strokes = new WeakMap(),
    ringed = (P, c = []) => {
      P.cv = new Curve(P, true, c);
      return P;
    };
  function band(pts, r, closed) {
    // the outline of a stroke that is 2r wide: closed loops, and whatever lies in an odd number of them is inside
    const key = r.toFixed(2) + !!closed,
      had = strokes.get(pts);
    if (had && had.key == key) return had.L;
    const cv = curve({ pts, closed }, r / 2.5),
      P = cv ? cv.P : [pts[0], pts[0]],
      h = max(r / 5, 1);
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of P) b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
    const x0 = b[0] - r - 2.5 * h,
      y0 = b[1] - r - 2.5 * h,
      nx = ceil((b[2] - b[0] + 2 * r) / h) + 6,
      ny = ceil((b[3] - b[1] + 2 * r) / h) + 6,
      D = new Float64Array(nx * ny).fill(-2 * h),
      e = r + 2 * h;
    for (let q = 1; q < P.length; q++) {
      const [u, v] = [P[q - 1], P[q]],
        i0 = max(0, floor((min(u[0], v[0]) - e - x0) / h)),
        i1 = min(nx - 1, ceil((max(u[0], v[0]) + e - x0) / h)),
        j0 = max(0, floor((min(u[1], v[1]) - e - y0) / h)),
        j1 = min(ny - 1, ceil((max(u[1], v[1]) + e - y0) / h));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const d = r - segDist([x0 + i * h, y0 + j * h], u, v)[0];
          if (d > D[j * nx + i]) D[j * nx + i] = d;
        }
    }
    const L = levels({ D, nx, ny, x0, y0, h }, 0)
      .filter(l => l.length > 5)
      .sort((a, b) => abs(areaOf(b)) - abs(areaOf(a)))
      .map(l => ringed(l));
    strokes.set(pts, { key, L });
    return L;
  }
  function wound(P, p) {
    let w = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[j],
        b = P[i],
        s = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (a[1] <= p[1]) {
        if (b[1] > p[1] && s > 0) w++;
      } else if (b[1] <= p[1] && s < 0) w--;
    }
    return w;
  } // how often an outline goes round a point
  function untwist(cv, c) {
    // an outline that crosses itself has several insides: all of them are filled, and what is left are borders that cross nothing
    const P = cv.P.slice(0, -1),
      n = P.length,
      { X, pass } = crossRings([P], c),
      l = pass[0];
    if (!X.length) return [Object.assign(P, { cv })];
    const cor = cv.corners.map(s => cv.seg(s + 1e-6)),
      A = []; // the pieces between two crossings that have an inside on one side only, with that side on their left
    l.forEach(([x, a], i) => {
      const [y, b] = l[(i + 1) % l.length],
        Q = [X[x]],
        K = [];
      for (let j = floor(a) + 1, e = floor(b) + (b > a ? 0 : n); j <= e; j++) {
        if (cor.includes(j % n)) K.push(Q.length);
        Q.push(P[j % n]);
      }
      Q.push(X[y]);
      let v = 0,
        u = 0;
      for (const t of [0.25, 0.5, 0.75]) {
        const j = clamp(floor(Q.length * t), 0, Q.length - 2),
          m = lerp(Q[j], Q[j + 1], 0.5),
          d = left(unit([Q[j + 1][0] - Q[j][0], Q[j + 1][1] - Q[j][1]]));
        v += wound(P, add(m, d, 0.3)) ? 1 : -1;
        u += wound(P, add(m, d, -0.3)) ? 1 : -1;
      }
      if (v > 0 == u > 0) return;
      if (v > 0) A.push({ x, y, Q, K });
      else A.push({ x: y, y: x, Q: Q.reverse(), K: K.map(k => Q.length - 1 - k) });
    });
    const out = [];
    while (A.length) {
      const f = A.pop(),
        Q = f.Q.slice(0, -1),
        K = [0, ...f.K];
      let r = f;
      for (let g = 0; r.y != f.x && g < 999; g++) {
        const z = r.Q[r.Q.length - 1],
          w = r.Q[r.Q.length - 2],
          d = atan2(w[1] - z[1], w[0] - z[0]);
        let b = -1,
          bt = Infinity;
        A.forEach((q, i) => {
          if (q.x != r.y) return;
          const t = turn(d - atan2(q.Q[1][1] - z[1], q.Q[1][0] - z[0]));
          if (t < bt) {
            bt = t;
            b = i;
          }
        });
        if (b < 0) break;
        r = A.splice(b, 1)[0];
        K.push(Q.length, ...r.K.map(k => k + Q.length));
        Q.push(...r.Q.slice(0, -1));
      }
      if (Q.length > 3 && abs(areaOf(Q)) > 20) out.push(ringed(Q, K));
    }
    return out.sort((a, b) => abs(areaOf(b)) - abs(areaOf(a)));
  }
  const known = new WeakMap();
  function loops(o, h = 5) {
    // the borders of a closed shape; what lies in an odd number of them is inside
    if (o.r) return band(o.pts, o.r, o.closed);
    const had = known.get(o.pts),
      key = h.toFixed(2);
    if (had && had[key]) return had[key];
    const cv = curve({ ...o, closed: true }, h),
      L = cv && cv.closed ? untwist(cv, max(8, 3 * h)) : [];
    known.set(o.pts, { ...had, [key]: L });
    return L;
  }
  const OFF = 0.45; // how far a shape keeps off one that lies on it, in cells
  function grow(P, d) {
    // the same outline, d further out; where it folds over itself the rule for what is inside throws the folds away
    const n = P.length,
      g = areaOf(P) > 0 ? 1 : -1,
      Q = P.map((p, i) => {
        const a = P[(i - 1 + n) % n],
          b = P[(i + 1) % n],
          u = left(unit([p[0] - a[0], p[1] - a[1]])),
          v = left(unit([b[0] - p[0], b[1] - p[1]])),
          m = unit([u[0] + v[0], u[1] + v[1]]);
        return add(p, m, (-g * d) / max(0.5, m[0] * u[0] + m[1] * u[1]));
      });
    return ringed(
      Q,
      P.cv.corners.map(s => P.cv.seg(s + 1e-6)),
    );
  }
  function unstep(P, cor, t) {
    // two corners next to each other, one way and back, are one
    const C = new Set(cor.map(i => P[i])),
      way = (a, b) => atan2(b[1] - a[1], b[0] - a[0]),
      bend = i => {
        const n = P.length,
          g = turn(way(P[i], P[(i + 1) % n]) - way(P[(i - 1 + n) % n], P[i]) + PI) - PI;
        return g;
      };
    for (let i = 0; i < P.length && P.length > 5; i++) {
      const j = (i + 1) % P.length;
      if (dist(P[i], P[j]) > t) continue;
      const g = bend(i),
        h = bend(j);
      if (g * h >= 0 || min(abs(g), abs(h)) < 0.5) continue;
      const m = lerp(P[i], P[j], 0.5);
      C.add(m);
      P[i] = m;
      P.splice(j, 1);
      i = max(-1, i - 3);
    }
    return { P, cor: P.map((p, i) => (C.has(p) ? i : -1)).filter(i => i >= 0) };
  }
  function seam(r, q, far) {
    // one border ends where the next begins: both are trimmed to the very place where they cross
    for (let g = 0; g < 6; g++) {
      const A = r.P,
        B = q.P,
        a = A[A.length - 2],
        b = A[A.length - 1],
        c = B[0],
        d = B[1],
        x = b[0] - a[0],
        y = b[1] - a[1],
        u = d[0] - c[0],
        v = d[1] - c[1],
        k = x * v - y * u;
      if (dist(b, c) > far) return [b, c];
      if (abs(k) < 0.2 * hypot(x, y) * hypot(u, v)) return [lerp(b, c, 0.5)];
      const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k,
        s = ((c[0] - a[0]) * y - (c[1] - a[1]) * x) / k,
        p = [a[0] + t * x, a[1] + t * y];
      if (t < 0 && A.length > 4) {
        A.pop();
        continue;
      }
      if (s > 1 && B.length > 4) {
        B.shift();
        q.cor = q.cor.map(i => i - 1);
        continue;
      }
      return dist(p, b) < far && dist(p, c) < far ? [p] : [b, c];
    }
    return [r.P[r.P.length - 1], q.P[0]];
  }
  function regionOf(lines, c, has) {
    // the closed borders of whatever `has` says is inside, put together from pieces of the lines given
    const runs = [],
      loops = [];
    for (const l of lines) {
      let P = l.cv.P.slice(0, -1),
        cor = new Set(l.cv.corners.map(s => l.cv.seg(s + 1e-6)));
      const n = P.length,
        look = () =>
          P.map((a, i) => {
            const b = P[(i + 1) % n],
              m = lerp(a, b, 0.5),
              N = left(unit([b[0] - a[0], b[1] - a[1]])),
              x = has(add(m, N, c * 0.01)),
              y = has(add(m, N, -c * 0.01));
            return x == y ? 0 : x ? 1 : -1;
          });
      let ok = look();
      if (ok.reduce((s, x) => s + x, 0) < 0) {
        P = P.slice().reverse();
        cor = new Set([...cor].map(i => n - 1 - i));
        ok = look();
      }
      ok = ok.map(x => x > 0); // the inside is on the left
      if (ok.every(Boolean)) {
        loops.push({ P, cor: [...cor] });
        continue;
      }
      for (let i = 0; i < n; i++)
        if (ok[i] && !ok[(i - 1 + n) % n]) {
          const Q = [P[i]],
            K = [];
          let j = i;
          while (ok[j]) {
            j = (j + 1) % n;
            Q.push(P[j]);
            if (cor.has(j)) K.push(Q.length - 1);
          }
          runs.push({ P: Q, cor: K });
        }
    }
    while (runs.length) {
      const R = [runs.pop()];
      for (let g = 0; g < 400; g++) {
        const l = R[R.length - 1].P,
          z = l[l.length - 1];
        let b = -1,
          bd = dist(z, R[0].P[0]);
        runs.forEach((q, i) => {
          const d = dist(z, q.P[0]);
          if (d < bd) {
            bd = d;
            b = i;
          }
        });
        if (b < 0) break;
        R.push(runs.splice(b, 1)[0]);
      }
      const m = R.length,
        J = R.map((r, i) => seam(r, R[(i + 1) % m], 0.35 * c)),
        P = [],
        cor = [];
      R.forEach((r, i) => {
        const j = J[(i - 1 + m) % m];
        P.push(j[j.length - 1]);
        cor.push(P.length - 1);
        r.cor.forEach(k => {
          if (k > 0 && k < r.P.length - 1) cor.push(P.length + k - 1);
        });
        P.push(...r.P.slice(1, -1));
        if (J[i].length > 1) {
          P.push(J[i][0]);
          cor.push(P.length - 1);
        }
      });
      if (P.length > 4) loops.push(unstep(P, cor, 0.12 * c));
    }
    return {
      has,
      loops: loops.map(l => new Curve(l.P, true, l.cor)).filter(l => l.W > 2.4 * c && abs(areaOf(l.P)) > 0.3 * c * c),
    };
  }
  const rims = P => [P, ...P.in, ...P.cuts.flat()];
  const uids = new WeakMap();
  let uidn = 0;
  const uid = a => {
      let u = uids.get(a);
      if (!u) uids.set(a, (u = ++uidn));
      return u;
    },
    sig = P =>
      [uid(P.o.pts), P.o.r || 0, P.o.closed ? 1 : 0, ...(P.o.cuts || []).map(k => uid(k.pts) + ':' + k.r)].join('.'); // one name for every list of points, so that what was worked out for a shape can be found again
  const memo = max_ => {
      const M = new Map();
      return (k, f) => {
        let v = M.get(k);
        if (v) {
          M.delete(k);
          M.set(k, v);
          return v;
        }
        v = f();
        M.set(k, v);
        if (M.size > max_) M.delete(M.keys().next().value);
        return v;
      };
    },
    land = memo(260),
    laid = memo(260);
  function lands(A, H, c) {
    // whose ground is it? shapes with the same filling share theirs, otherwise the one on top takes it
    const n = A.length,
      d = OFF * c,
      g = max(0.7 * c, 10),
      Z = A.map(P => new Body(P, d, g)),
      hole = H.map(P => new Body(P, 0, g)),
      key = A.map(P => P.o.land || (P.o.pat || 'sq') + '/' + (P.o.rot || 0)),
      B = A.map(P => {
        let b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const p of P) b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
        return b;
      });
    const meet = A.map((_, i) =>
        A.map(
          (_, j) =>
            j < i &&
            B[i][0] <= B[j][2] &&
            B[j][0] <= B[i][2] &&
            B[i][1] <= B[j][3] &&
            B[j][1] <= B[i][3] &&
            (A[i].some(p => Z[j].has(p)) || A[j].some(p => Z[i].has(p))),
        ),
      ),
      touch = (i, j) => (i > j ? meet[i][j] : meet[j][i]);
    const f = A.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i];
        return i;
      };
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (key[i] == key[j] && meet[i][j]) f[find(i)] = find(j);
    return A.map((_, g) => g)
      .filter(g => find(g) == g)
      .map(g => {
        const ids = A.map((_, i) => i).filter(i => find(i) == g),
          over = A.map((_, j) => j).filter(j => find(j) != g && ids.some(i => i < j && touch(i, j))),
          name = [
            c,
            ...A.map((P, i) => (ids.includes(i) ? '+' + sig(P) : over.includes(i) ? '-' + sig(P) : '')).filter(Boolean),
            ...H.map(P => 'o' + sig(P)),
          ].join(' ');
        return {
          ids,
          key: name,
          ...land(name, () => {
            const has = p => {
              for (const h of hole) if (h.has(p)) return false;
              for (const i of ids) {
                if (!Z[i].has(p)) continue;
                let ok = true;
                for (const j of over)
                  if (j > i && Z[j].near(p)) {
                    ok = false;
                    break;
                  }
                if (ok) return true;
              }
              return false;
            };
            const r = {
              cut: over.length > 0,
              ...regionOf(
                [
                  ...ids.flatMap(i => rims(A[i])),
                  ...H.flatMap(rims),
                  ...over.flatMap(j => rims(A[j]).map((q, k) => grow(q, k ? -d : d))),
                ],
                c,
                has,
              ),
            };
            if (r.cut || H.length || ids.some(i => A[i].cuts.length))
              r.loops = r.loops.filter(l => {
                const a = areaOf(l.P);
                return a < 0 || a > 1.1 * c * c;
              });
            return r;
          }),
        }; // crumbs are swept away
      });
  }
  function outlines(ob, c) {
    const mk = o => {
      const L = loops(o, c / 8);
      return L.length && (o.r || L.reduce((s, l) => s + abs(areaOf(l)), 0) > 0.2 * c * c)
        ? Object.assign(L[0].slice(), {
            cv: L[0].cv,
            o,
            in: L.slice(1),
            cuts: (o.cuts || []).map(k => band(k.pts, k.r, false)).filter(q => q.length),
          })
        : null;
    };
    return {
      A: ob
        .filter(o => o.mode == 'area')
        .map(mk)
        .filter(Boolean),
      H: ob
        .filter(o => o.mode == 'hole')
        .map(mk)
        .filter(Boolean),
    };
  }
  function apart(r, c) {
    // ground that lies in several pieces is filled piece by piece, so that no cell reaches from one to another
    const O = r.loops.filter(l => areaOf(l.P) > 0);
    if (O.length < 2) return [r];
    const g = max(0.7 * c, 10),
      Z = O.map(l => new Zone(l.P, 0, g)),
      isle = O.map((_, i) =>
        O.map((_, j) => j).filter(j => j != i && Z[i].has(O[j].P[0]) && abs(areaOf(O[j].P)) < abs(areaOf(O[i].P))),
      ),
      mine = i => p => Z[i].has(p) && !isle[i].some(j => Z[j].has(p));
    return O.map((l, i) => {
      const on = mine(i);
      return {
        ...r,
        part: i,
        key: r.key + '#' + i,
        loops: [l, ...r.loops.filter(h => areaOf(h.P) < 0 && on(h.P[0]))],
        has: p => on(p) && r.has(p),
      };
    });
  }
  const ground = (ob, c) => {
    const { A, H } = outlines(ob, c);
    return lands(A, H, c).map(r => ({
      ...r,
      objs: r.ids.map(i => A[i].o),
      P: r.ids.map(i => A[i]),
      holed: H.length > 0,
    }));
  }; // the same for fillings that are woven elsewhere
  const facePts = (f, V) => f.map(i => V[i]);
  function lattice(pat, box, c) {
    // faces of a regular tiling that fits the box exactly
    const [x0, y0, x1, y1] = box,
      W = max(x1 - x0, c * 0.5),
      H = max(y1 - y0, c * 0.5),
      V = [],
      M = new Map(),
      F = [];
    const v = (x, y) => {
      const k = round(x * 8) + ',' + round(y * 8);
      let i = M.get(k);
      if (i == null) {
        i = V.length;
        V.push([x, y]);
        M.set(k, i);
      }
      return i;
    };
    if (pat == 'tri') {
      const ny = max(1, round(H / (1.08 * c))),
        h = H / ny,
        nx = max(1, round(W / (h * 1.1547))),
        a = W / nx,
        X = (i, j) => x0 + (i + (j % 2 ? 0.5 : 0)) * a,
        Y = j => y0 + j * h;
      for (let j = 0; j < ny; j++)
        for (let i = -1; i <= nx; i++) {
          const o = j % 2;
          F.push([v(X(i, j), Y(j)), v(X(i + 1, j), Y(j)), v(X(i + o, j + 1), Y(j + 1))]);
          F.push([v(X(i + 1, j), Y(j)), v(X(i + 1 + o, j + 1), Y(j + 1)), v(X(i + o, j + 1), Y(j + 1))]);
        }
    } else if (pat == 'hex') {
      const b = c * 0.8,
        nx = max(1, round(W / (b * 1.732))),
        w = W / nx,
        ny = max(1, round((H - b * 0.5) / (b * 1.5))),
        t = H / (ny * 1.5 + 0.5),
        cx = i => x0 + (i + 0.5) * w;
      for (let j = 0; j < ny; j++)
        for (let i = -1; i <= nx; i++) {
          const X = cx(i) + (j % 2 ? w / 2 : 0),
            Y = y0 + t + j * 1.5 * t;
          F.push([
            v(X, Y - t),
            v(X + w / 2, Y - t / 2),
            v(X + w / 2, Y + t / 2),
            v(X, Y + t),
            v(X - w / 2, Y + t / 2),
            v(X - w / 2, Y - t / 2),
          ]);
        }
    } else {
      const nx = max(1, round(W / c)),
        ny = max(1, round(H / c)),
        a = W / nx,
        b = H / ny;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++)
          F.push([
            v(x0 + i * a, y0 + j * b),
            v(x0 + (i + 1) * a, y0 + j * b),
            v(x0 + (i + 1) * a, y0 + (j + 1) * b),
            v(x0 + i * a, y0 + (j + 1) * b),
          ]);
    }
    return { V, F };
  }
  function borderOf(F) {
    // directed border edges, face on the left
    const D = new Set();
    for (const f of F) for (let i = 0; i < f.length; i++) D.add(f[i] + '_' + f[(i + 1) % f.length]);
    const nx = new Map();
    let pinch = null;
    for (const f of F)
      for (let i = 0; i < f.length; i++) {
        const a = f[i],
          b = f[(i + 1) % f.length];
        if (!D.has(b + '_' + a)) {
          if (nx.has(a)) pinch = a;
          nx.set(a, b);
        }
      }
    return { nx, pinch };
  }
  function insetPoint(l, u, ins, c) {
    const k = l.corners.find(q => abs(q - u) < 1e-6 || abs(abs(q - u) - l.W) < 1e-6),
      p = l.at(u);
    if (k == null) return add(p, left(l.dir(u, c * 0.22)), ins);
    const a = l.dir(u - c * 0.2, c * 0.12),
      b = l.dir(u + c * 0.2, c * 0.12),
      n = unit([left(a)[0] + left(b)[0], left(a)[1] + left(b)[1]]),
      s = max(0.55, n[0] * left(a)[0] + n[1] * left(a)[1]);
    return add(p, n, ins / s);
  }
  const circular = reg => {
    const P = reg.loops[0].P,
      m = pole(P.slice(0, -1));
    let a = Infinity,
      b = 0;
    for (const p of P) {
      const d = dist(p, m);
      a = min(a, d);
      b = max(b, d);
    }
    return reg.loops.length < 2 && b < 1.22 * a;
  };
  function fillRegion(net, reg, pat, c, rot) {
    const ins = c * 0.28;
    if (!reg.loops.length) return null;
    if (pat == 'ring') {
      const v = net.V.length,
        e = net.E.length,
        r = ringMesh(net, reg, c, ins);
      if (r && (circular(reg) || rough(net, v, e) < (r.corner ? 0.5 : 0.36))) return r;
      net.V.length = net.par.length = v;
      net.E.length = e;
      pat = 'free';
    } // a radial net only where the shape is round enough for it
    if (pat == 'free') {
      const r = pave(net, reg, c, ins);
      if (r) return r;
      pat = 'sq';
    }
    const ca = cos(rot || 0),
      sa = sin(rot || 0),
      R = p => [p[0] * ca + p[1] * sa, -p[0] * sa + p[1] * ca],
      Q = p => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca];
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of reg.loops)
      for (const q of l.P) {
        const p = R(q);
        b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
      }
    const L = lattice(pat, [b[0] + ins, b[1] + ins, b[2] - ins, b[3] - ins], c),
      V = L.V.map(Q);
    const cover = L.F.map(f => {
      const P = facePts(f, V),
        m = [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
      let n = 0,
        k = 0;
      for (const t of [0, 0.45, 0.9])
        for (const p of t ? P : [m]) {
          n++;
          if (reg.has(lerp(m, p, t))) k++;
        }
      return k / n;
    });
    let on = cover.map(x => x >= 0.5);
    if (!on.some(Boolean)) {
      const i = cover.indexOf(max(...cover));
      if (cover[i] > 0.12) on[i] = true;
      else return null;
    }
    for (let g = 0; g < 60; g++) {
      const { pinch } = borderOf(L.F.filter((_, i) => on[i]));
      if (pinch == null) break;
      let bi = -1,
        bs = -1,
        wi = -1,
        ws = 2;
      L.F.forEach((f, i) => {
        if (!f.includes(pinch)) return;
        if (!on[i] && cover[i] > bs) {
          bs = cover[i];
          bi = i;
        }
        if (on[i] && cover[i] < ws) {
          ws = cover[i];
          wi = i;
        }
      });
      if (bs > 0.25) on[bi] = true;
      else on[wi] = false;
    }
    let F = L.F.filter((_, i) => on[i]),
      got = settle(F, V, reg, ins, c);
    const cnt = new Map();
    F.forEach(f => f.forEach(i => cnt.set(i, (cnt.get(i) || 0) + 1)));
    let cutAny = false;
    F = F.map(f => {
      if (f.length < 4) return f;
      const bad = f.filter((v, i) => {
        if (cnt.get(v) != 1 || got.pinned.has(v)) return false;
        const a = got.at.get(f[(i - 1 + f.length) % f.length]),
          p = got.at.get(v),
          b2 = got.at.get(f[(i + 1) % f.length]);
        return dev(atan2(a[1] - p[1], a[0] - p[0]) - atan2(b2[1] - p[1], b2[0] - p[0])) > 2.4;
      });
      if (bad.length != 1) return f;
      cutAny = true;
      return f.filter(v => v != bad[0]);
    });
    if (cutAny) got = settle(F, V, reg, ins, c);
    const id = new Map(),
      S = new Set();
    for (const i of new Set(F.flat())) id.set(i, net.v(got.at.get(i)));
    for (const f of F)
      for (let i = 0; i < f.length; i++) {
        const a = id.get(f[i]),
          d = id.get(f[(i + 1) % f.length]),
          k = a < d ? a + '_' + d : d + '_' + a;
        if (!S.has(k)) {
          S.add(k);
          net.e(a, d);
        }
      }
    return { has: reg.has, loops: got.loops.map(l => l.map(i => id.get(i))) };
  }
  function settle(F, V, reg, ins, c) {
    // slide the border of a mesh onto the outline, then let the inside relax
    const { nx } = borderOf(F),
      at = new Map(),
      fixed = new Set(),
      pinned = new Set(),
      loops = [];
    for (const i of new Set(F.flat())) at.set(i, V[i]);
    const left_ = new Set(nx.keys());
    while (left_.size) {
      const s = left_.values().next().value,
        l = [];
      let i = s;
      do {
        l.push(i);
        left_.delete(i);
        i = nx.get(i);
      } while (i != null && i != s && left_.has(i));
      loops.push(l);
    }
    const taken = new Map();
    for (const l of loops) {
      const P = facePts(l, V),
        sg = areaOf(P) > 0;
      let best = null,
        bd = Infinity;
      for (const r of reg.loops) {
        if (areaOf(r.P) > 0 != sg) continue;
        let d = 0;
        for (const p of P) d += distTo(r.P, p);
        if (d < bd) {
          bd = d;
          best = r;
        }
      }
      if (!best) best = reg.loops[0];
      l.r = best;
      l.len = P.reduce((s, p, i) => s + dist(p, P[(i + 1) % P.length]), 0);
      taken.set(best, (taken.get(best) || 0) + 1);
    }
    for (const l of loops) {
      const r = l.r,
        n = l.length,
        on = (r, p) => {
          let d = Infinity,
            u = 0;
          for (let i = 1; i < r.P.length; i++) {
            const q = segDist(p, r.P[i - 1], r.P[i]);
            if (q[0] < d) {
              d = q[0];
              u = r.L[i - 1] + q[1] * (r.L[i] - r.L[i - 1]);
            }
          }
          return [d, u];
        },
        near = p => on(r, p);
      const lost =
        areaOf(r.P) > 0 ? reg.loops.filter(h => areaOf(h.P) < 0 && !taken.has(h) && inside(r.P, h.P[0])) : [];
      if (lost.length) {
        for (const i of l) {
          let b = null;
          for (const q of [r, ...lost]) {
            const [d, u] = on(q, V[i]);
            if (!b || d < b[0]) b = [d, u, q];
          }
          if (b[0] < c * 0.95) at.set(i, insetPoint(b[2], b[1], ins, c));
          fixed.add(i);
        }
        continue;
      } // the strip beside an opening is too narrow for a cell: this border follows the outline and the opening in one go
      if (taken.get(r) > 1 || r.W > 1.75 * l.len) {
        for (const i of l) {
          const [d, u] = near(V[i]);
          if (d < c * 0.95) at.set(i, insetPoint(r, u, ins, c));
          fixed.add(i);
        }
        continue;
      }
      const N = l.map(i => near(V[i]));
      let s = 0;
      N.forEach((q, i) => {
        if (q[0] < N[s][0]) s = i;
      });
      const U = new Array(n);
      U[0] = N[s][1];
      let ok = true; // unroll along the outline, always forwards
      for (let k = 1; k < n; k++) {
        let u = N[(s + k) % n][1];
        while (u < U[k - 1] - r.W / 2) u += r.W;
        while (u > U[k - 1] + r.W / 2) u -= r.W;
        U[k] = max(u, U[k - 1]);
      }
      if (U[n - 1] > U[0] + r.W) ok = false;
      if (!ok) for (let k = 0; k < n; k++) U[k] = U[0] + (r.W * k) / n;
      const pin = new Array(n).fill(false),
        relax = (w, m) => {
          for (let g = 0; g < m; g++) {
            const o = U.slice();
            for (let k = 0; k < n; k++)
              if (!pin[k]) {
                const a = k ? o[k - 1] : o[n - 1] - r.W,
                  b = k < n - 1 ? o[k + 1] : o[0] + r.W;
                U[k] = o[k] * (1 - w) + ((a + b) / 2) * w;
              }
          }
        };
      relax(0.5, 6);
      for (const q of r.corners) {
        const a = r.dir(q - c * 0.25, c * 0.2),
          e = r.dir(q + c * 0.25, c * 0.2);
        if (dev(atan2(a[1], a[0]) - atan2(e[1], e[0])) < 0.45) continue;
        let bk = -1,
          d = Infinity,
          bu = 0;
        for (let k = 0; k < n; k++) {
          if (pin[k]) continue;
          let u = q;
          while (u < U[k] - r.W / 2) u += r.W;
          while (u > U[k] + r.W / 2) u -= r.W;
          if (abs(u - U[k]) < d) {
            d = abs(u - U[k]);
            bk = k;
            bu = u;
          }
        }
        if (bk >= 0 && d < 1.3 * c) {
          const lo = bk ? U[bk - 1] : U[n - 1] - r.W,
            hi = bk < n - 1 ? U[bk + 1] : U[0] + r.W;
          if (bu > lo && bu < hi) {
            U[bk] = bu;
            pin[bk] = true;
          }
        }
      }
      relax(0.6, 24);
      for (let k = 0; k < n; k++) {
        const i = l[(s + k) % n],
          q = r.corners.find(z => {
            const d = abs((((U[k] - z) % r.W) + r.W) % r.W);
            return pin[k] && min(d, r.W - d) < 1e-3;
          });
        at.set(i, insetPoint(r, q != null ? q : U[k], ins, c));
        fixed.add(i);
        if (q != null) pinned.add(i);
      }
    }
    const nb = new Map(),
      link = (a, b) => {
        (nb.get(a) || nb.set(a, new Set()).get(a)).add(b);
        (nb.get(b) || nb.set(b, new Set()).get(b)).add(a);
      };
    for (const f of F) for (let i = 0; i < f.length; i++) link(f[i], f[(i + 1) % f.length]);
    for (let g = 0; g < 70; g++)
      for (const [i, N] of nb)
        if (!fixed.has(i)) {
          let x = 0,
            y = 0;
          for (const j of N) {
            x += at.get(j)[0];
            y += at.get(j)[1];
          }
          at.set(i, [x / N.size, y / N.size]);
        }
    return { at, pinned, loops };
  }
  function ringMesh(net, reg, c, ins) {
    // rings and spokes around the middle; needs a shape that sees its own centre
    if (reg.loops.length != 1) return null;
    const l = reg.loops[0],
      P = l.P.slice(0, -1),
      A = areaOf(P);
    if (A <= 0) return null;
    let x = 0,
      y = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const k = P[j][0] * P[i][1] - P[i][0] * P[j][1];
      x += (P[i][0] + P[j][0]) * k;
      y += (P[i][1] + P[j][1]) * k;
    }
    let C = [x / (6 * A), y / (6 * A)];
    if (inside(P, C)) {
      let d = distTo(P, C, true);
      for (let h = sqrt(A) * 0.15; h > c * 0.04; h /= 2)
        for (let g = 0; g < 12; g++) {
          let b = null;
          for (const q of [
            [0, h],
            [0, -h],
            [h, 0],
            [-h, 0],
          ]) {
            const z = [C[0] + q[0], C[1] + q[1]],
              e = inside(P, z) ? distTo(P, z, true) : 0;
            if (e > d + 1e-6) {
              d = e;
              b = z;
            }
          }
          if (!b) break;
          C = b;
        }
    } // the roomiest spot, not the centre of mass
    let t = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length],
        d = (a[0] - C[0]) * (b[1] - C[1]) - (a[1] - C[1]) * (b[0] - C[0]);
      if (d < -1e-6 * A) return null;
      t += d;
    }
    const g = cornerMesh(net, reg, l, C, c, ins);
    if (g) return Object.assign(g, { corner: true });
    const R = (2 * A) / l.W - ins /* mean distance from the middle to the sides */,
      K = max(1, round(R / c - 0.35)),
      D = 1 / (K + 0.5),
      cor = l.corners
        .filter(q => {
          const a = l.dir(q - c * 0.25, c * 0.2),
            e = l.dir(q + c * 0.25, c * 0.2);
          return dev(atan2(a[1], a[0]) - atan2(e[1], e[0])) > 0.45;
        })
        .sort((a, b) => a - b);
    let h = max(0, ceil(Math.log2((0.66 * (K + 0.5)) / 0.5)));
    const cut = cor.length > 1 ? cor : [cor[0] || 0];
    let U = [];
    const sweep = (a, e) => {
      let s = 0;
      for (let i = 0; i < 60; i++) {
        const p = l.at(a + ((e - a) * i) / 60),
          q = l.at(a + ((e - a) * (i + 1)) / 60);
        s += abs((p[0] - C[0]) * (q[1] - C[1]) - (p[1] - C[1]) * (q[0] - C[0])) / (dist(lerp(p, q, 0.5), C) || 1);
      }
      return s;
    };
    for (; h >= 0; h--) {
      U = [];
      const q = 2 ** h;
      let tight = false;
      cut.forEach((a, i) => {
        const e = i + 1 < cut.length ? cut[i + 1] : cut[0] + l.W,
          w = sweep(a, e),
          m = q * max(1, round(w / (c * 1.02 * q) - 0.9 * max(0, 0.95 - w / (e - a))));
        if (w / m < 0.72 * c) tight = true;
        for (let j = 0; j < m; j++) U.push(j ? (a + ((e - a) * j) / m) % l.W : a);
      });
      if (!tight || !h) break;
    }
    const B = U.map(u => insetPoint(l, u, ins, c)),
      rings = [];
    let I = B.map((_, i) => i),
      per = sweep(0, l.W) * (1 - ins / (R + ins));
    for (let k = 0; k <= K; k++) {
      const rho = 1 - k * D;
      if (k) {
        if ((per * rho) / I.length < 0.7 * c && I.length % 2 == 0 && I.length >= 6) I = I.filter((_, i) => i % 2 == 0);
        if ((per * rho) / I.length < 0.46 * c) break;
      }
      const row = I.map(i => net.v(lerp(C, B[i], rho)));
      row.key = I;
      rings.push(row);
      net.chain([...row, row[0]]);
      if (k) {
        const o = rings[k - 1];
        row.forEach((v, j) => net.e(v, o[o.key.indexOf(I[j])]));
      }
    }
    const z = rings[rings.length - 1];
    if (z.length > 9 || (rings.length == 1 && z.length > 4)) {
      const v = net.v(C);
      z.forEach((w, i) => {
        if (z.length < 8 || i % 2 == 0) net.e(v, w);
      });
    }
    return { has: reg.has, loops: [rings[0]] };
  }

  function cornerMesh(net, reg, l, C, c, ins) {
    // shapes with corners: one grid per corner, held between the middle and the sides next to it
    const bendAt = q => {
        const a = l.dir(q - c * 0.25, c * 0.2),
          e = l.dir(q + c * 0.25, c * 0.2);
        return turn(atan2(e[1], e[0]) - atan2(a[1], a[0]) + PI) - PI;
      },
      cor = l.corners.slice().sort((a, b) => a - b),
      T = cor.filter(q => bendAt(q) > 0.45),
      m = T.length;
    if (m < 3 || m > 8) return null;
    const U = T.map((t, i) => {
      const p = i ? T[i - 1] : T[m - 1] - l.W,
        dip = cor.flatMap(q => [q, q - l.W]).filter(q => q > p && q < t && bendAt(q) < -0.45),
        L = dip.length ? dip : Array.from({ length: 61 }, (_, k) => p + (t - p) * (0.2 + 0.01 * k));
      return L.reduce((a, b) => (dist(l.at(b), C) < dist(l.at(a), C) - 1e-6 ? b : a));
    }); // the place on each side where the spoke from the middle lands
    const nx = i => (i + 1) % m,
      pv = i => (i - 1 + m) % m,
      B = U.map(u => insetPoint(l, u, ins, c)),
      spoke = B.map(b => dist(b, C)),
      up = i => T[i] - U[i],
      down = i => (((U[nx(i)] - T[i]) % l.W) + l.W) % l.W;
    const fat = T.map((_, i) => {
        const Q = [C, B[i], insetPoint(l, T[i], ins, c), B[nx(i)]];
        return abs(areaOf(Q)) / ((((spoke[i] + down(i)) / 2) * (spoke[nx(i)] + up(i))) / 2);
      }),
      n = T.map((_, i) =>
        max(1, round((((2 * spoke[i] + down(i) + up(pv(i))) / 4) * sqrt((fat[i] + fat[pv(i)]) / 2)) / c)),
      );
    const mid = net.v(C),
      sp = B.map((b, i) => Array.from({ length: n[i] + 1 }, (_, k) => (k ? net.v(lerp(C, b, k / n[i])) : mid))),
      loop = [],
      free = new Set(sp.flatMap(s => s.slice(1, -1)));
    sp.forEach(s => net.chain(s));
    T.forEach((t, i) => {
      const a = n[i],
        b = n[nx(i)],
        s1 = sp[i],
        s2 = sp[nx(i)],
        tip = net.v(insetPoint(l, t, ins, c)),
        o1 = Array.from({ length: b + 1 }, (_, w) =>
          w == 0 ? s1[a] : w == b ? tip : net.v(insetPoint(l, U[i] + (up(i) * w) / b, ins, c)),
        ),
        o2 = Array.from({ length: a + 1 }, (_, u) =>
          u == 0 ? s2[b] : u == a ? tip : net.v(insetPoint(l, t + down(i) * (1 - u / a), ins, c)),
        ),
        P = v => net.V[v];
      const G = Array.from({ length: a + 1 }, (_, u) =>
        Array.from({ length: b + 1 }, (_, w) => {
          if (w == 0) return s1[u];
          if (u == 0) return s2[w];
          if (u == a) return o1[w];
          if (w == b) return o2[u];
          const x = u / a,
            y = w / b,
            v = net.v(
              [0, 1].map(
                k =>
                  (1 - y) * P(s1[u])[k] +
                  y * P(o2[u])[k] +
                  (1 - x) * P(s2[w])[k] +
                  x * P(o1[w])[k] -
                  ((1 - x) * (1 - y) * C[k] +
                    x * (1 - y) * P(s1[a])[k] +
                    (1 - x) * y * P(s2[b])[k] +
                    x * y * P(tip)[k]),
              ),
            );
          free.add(v);
          return v;
        }),
      );
      for (let u = 1; u <= a; u++) net.chain(G[u]);
      for (let w = 1; w <= b; w++) net.chain(G.map(g => g[w]));
      loop.push(...o1, ...o2.slice(1, -1).reverse());
    });
    const nb = new Map();
    for (const [a, b] of net.E)
      for (const [p, q] of [
        [a, b],
        [b, a],
      ])
        if (free.has(p)) (nb.get(p) || nb.set(p, []).get(p)).push(q);
    const home = new Map([...nb.keys()].map(v => [v, net.V[v]])),
      far = c * 0.35;
    for (let g = 0; g < 4; g++)
      for (const [v, N] of nb) {
        const p = lerp(
            net.V[v],
            [0, 1].map(k => N.reduce((s, q) => s + net.V[q][k], 0) / N.length),
            0.5,
          ),
          h = home.get(v),
          d = dist(p, h);
        net.V[v] = d > far ? lerp(h, p, far / d) : p;
      }
    return { has: reg.has, loops: [loop] };
  }

  /* ---------- a net for any outline: rows of points that run along it, further and further in, joined to triangles and these in pairs to four-sided cells ---------- */
  function delaunay(P) {
    // Bowyer and Watson: put the points in one by one, and join each to the rim of all circles it falls into
    const n = P.length,
      b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of P) {
      b[0] = min(b[0], p[0]);
      b[1] = min(b[1], p[1]);
      b[2] = max(b[2], p[0]);
      b[3] = max(b[3], p[1]);
    }
    const d = max(b[2] - b[0], b[3] - b[1]) * 20 + 10,
      x = (b[0] + b[2]) / 2,
      y = (b[1] + b[3]) / 2,
      Q = [...P, [x - d, y - d], [x + d, y - d], [x, y + d]],
      E = new Map(),
      key = (a, b) => a * 65536 + b,
      all = new Set();
    const put = (a, b, c) => {
        const A = Q[a],
          u = Q[b][0] - A[0],
          v = Q[b][1] - A[1],
          w = Q[c][0] - A[0],
          z = Q[c][1] - A[1],
          D = 2 * (u * z - v * w) || 1e-12,
          l = u * u + v * v,
          k = w * w + z * z,
          X = (z * l - v * k) / D,
          Y = (u * k - w * l) / D,
          t = { v: [a, b, c], x: A[0] + X, y: A[1] + Y, r: (X * X + Y * Y) * (1 - 1e-10) };
        all.add(t);
        E.set(key(a, b), t);
        E.set(key(b, c), t);
        E.set(key(c, a), t);
        return t;
      },
      side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    let t = put(n, n + 1, n + 2);
    for (let i = 0; i < n; i++) {
      const p = Q[i];
      for (let g = 0; g < 3 * n + 9; g++) {
        const v = t.v,
          k = [0, 1, 2].find(k => side(Q[v[k]], Q[v[(k + 1) % 3]], p) < 0 && E.has(key(v[(k + 1) % 3], v[k])));
        if (k == null) break;
        t = E.get(key(v[(k + 1) % 3], v[k]));
      }
      const bad = new Set([t]),
        rim = [];
      for (const u of bad)
        for (let k = 0; k < 3; k++) {
          const z = E.get(key(u.v[(k + 1) % 3], u.v[k]));
          if (z && !bad.has(z) && (p[0] - z.x) ** 2 + (p[1] - z.y) ** 2 < z.r) bad.add(z);
        }
      for (const u of bad)
        for (let k = 0; k < 3; k++) {
          const a = u.v[k],
            b = u.v[(k + 1) % 3];
          if (!bad.has(E.get(key(b, a)))) rim.push([a, b]);
        }
      for (const u of bad) {
        all.delete(u);
        for (let k = 0; k < 3; k++) E.delete(key(u.v[k], u.v[(k + 1) % 3]));
      }
      for (const [a, b] of rim) t = put(a, b, i);
    }
    return [...all].map(t => t.v).filter(v => v[0] < n && v[1] < n && v[2] < n);
  }
  function likeness(reg, c) {
    // the turns and mirrors that carry a piece of ground onto itself; the first one leaves everything where it is
    const L = reg.loops;
    let a = 0,
      x = 0,
      y = 0;
    for (const l of L)
      for (let i = 1; i < l.P.length; i++) {
        const p = l.P[i - 1],
          q = l.P[i],
          w = p[0] * q[1] - q[0] * p[1];
        a += w;
        x += (p[0] + q[0]) * w;
        y += (p[1] + q[1]) * w;
      }
    const m = [x / a / 3, y / a / 3],
      out = [p => p];
    if (!Number.isFinite(m[0] + m[1])) return { S: out, m, n: 1, M: null };
    const T = L.flatMap(l =>
        Array.from({ length: max(10, min(40, round(l.W / c))) }, (_, i, A) => l.at(((i + 0.37) * l.W) / 40)),
      ),
      t = max(0.05 * c, 1.2),
      near = q =>
        L.some(l => {
          for (let i = 1; i < l.P.length; i++) {
            const u = l.P[i - 1],
              v = l.P[i];
            if (abs(u[0] - q[0]) > 9 * c && abs(u[1] - q[1]) > 9 * c) continue;
            if (segDist(q, u, v)[0] < t) return true;
          }
          return false;
        }),
      fits = g => T.every(p => near(g(p))),
      spin = w => {
        const k = cos(w),
          s = sin(w);
        return p => [m[0] + (p[0] - m[0]) * k - (p[1] - m[1]) * s, m[1] + (p[0] - m[0]) * s + (p[1] - m[1]) * k];
      },
      flip = w => {
        const k = cos(2 * w),
          s = sin(2 * w);
        return p => [m[0] + (p[0] - m[0]) * k + (p[1] - m[1]) * s, m[1] + (p[0] - m[0]) * s - (p[1] - m[1]) * k];
      };
    let n = 1;
    for (const k of [8, 6, 5, 4, 7, 9, 10, 12, 3, 2])
      if (fits(spin(TAU / k))) {
        n = k;
        break;
      }
    let far = null,
      d = 0;
    for (const p of L[0].P) {
      const e = dist(p, m);
      if (e > d) {
        d = e;
        far = p;
      }
    }
    const M = [PI / 2, 0, ...(far ? [atan2(far[1] - m[1], far[0] - m[0])] : [])].find(w => fits(flip(w)));
    for (let k = 1; k < n; k++) out.push(spin((k * TAU) / n));
    if (M != null) for (let k = 0; k < n; k++) out.push(flip(M + (k * PI) / n));
    return { S: out, m, n, M: M == null ? null : Array.from({ length: n }, (_, k) => flip(M + (k * PI) / n)) };
  }
  function pave(net, reg, c, ins, note) {
    if (!reg.loops.length) return null;
    const turnsOut = l => areaOf(l.P) > 0,
      f = field(
        reg.loops.filter(turnsOut).map(l => l.P.slice(0, -1)),
        reg.loops.filter(l => !turnsOut(l)).map(l => l.P.slice(0, -1)),
        c / 6,
        0.6,
      ),
      V = [],
      H = new Map(),
      cell = p => floor(p[0] / c) * 65537 + floor(p[1] / c);
    let deep = 0;
    for (const v of f.D) if (v > deep) deep = v;
    const put = p => {
        const k = cell(p),
          l = H.get(k);
        l ? l.push(p) : H.set(k, [p]);
        return V.push(p) - 1;
      },
      near = p => {
        let d = c;
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++) for (const q of H.get(cell(p) + x * 65537 + y) || []) d = min(d, dist(p, q));
        return d;
      };
    const like = likeness(reg, c),
      G_ = like.S,
      sow =
        G_.length < 2
          ? put
          : p => {
              for (let t = 0; t < 5; t++) {
                const L = [];
                let d = Infinity,
                  m = null;
                for (const g of G_) {
                  const q = g(p);
                  if (L.some(z => dist(z, q) < 0.02 * c)) continue;
                  for (const z of L) {
                    const e = dist(z, q);
                    if (e < d) {
                      d = e;
                      m = [z, q];
                    }
                  }
                  L.push(q);
                }
                if (d > 0.66 * c) {
                  L.forEach(put);
                  return;
                }
                p = t < 4 ? lerp(m[0], m[1], 0.5) : like.m;
              }
              if (near(like.m) > 0.5 * c) put(like.m);
            },
      onAxis = l => {
        if (!like.M) return 0;
        let b = 0,
          d = Infinity;
        for (let i = 0; i < 240; i++) {
          const s = (i * l.W) / 240,
            p = l.at(s);
          for (const g of like.M) {
            const e = dist(g(p), p);
            if (e < d) {
              d = e;
              b = s;
            }
          }
        }
        return b;
      },
      many = l => (like.n > 1 && inside(l.P.slice(0, -1), like.m) ? k => like.n * max(1, round(k / like.n)) : k => k); // what is sown at one place is sown wherever the shape looks the same
    const rim = reg.loops.flatMap(l => {
      const cor = l.corners.slice().sort((a, b) => a - b),
        cut = cor.length ? cor : [onAxis(l)];
      return cut.flatMap((a, i) => {
        const e = i + 1 < cut.length ? cut[i + 1] : cut[0] + l.W,
          m = cor.length ? max(cut.length < 3 ? 2 : 1, round((e - a) / c)) : many(l)(max(2, round((e - a) / c)));
        return Array.from({ length: m }, (_, j) => [j, insetPoint(l, (a + ((e - a) * j) / m) % l.W, ins, c)]);
      });
    });
    for (const [j, p] of rim)
      if (!j && near(p) > 0.3 * c) (G_.length < 2 || reg.loops.some(l => l.corners.length) ? put : sow)(p);
    for (const [j, p] of rim) if (j && near(p) > 0.58 * c && reg.has(p)) sow(p); // the first row lies on the outline and has its corners
    const step = clamp((deep - ins) / max(1, round((deep - ins) / c)), 0.88 * c, 1.12 * c);
    for (let t = ins + step; t < deep; t += step)
      for (const P of levels(f, t)) {
        const l = new Curve(P, true);
        if (l.W < 2.2 * c) {
          const m = [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
          if (near(m) > 0.7 * c) sow(m);
          continue;
        }
        const n = many(l)(max(3, round(l.W / c))),
          s0 = like.M ? onAxis(l) : 0,
          at = (i, q) => l.at(s0 + ((i + q / 10) * l.W) / n);
        let best = 0,
          bd = Infinity;
        for (let q = 0; q < 10; q += like.M ? 5 : 1) {
          let d = 0;
          for (let i = 0; i < n; i += max(1, n >> 4)) d += near(at(i, q));
          if (d < bd) {
            bd = d;
            best = q;
          }
        }
        if (G_.length < 2)
          Array.from({ length: n }, (_, i) => at(i, best))
            .filter(p => near(p) > 0.62 * c)
            .forEach(put);
        else
          for (let i = 0; i < n; i++) {
            const p = at(i, best);
            if (near(p) > 0.62 * c) sow(p);
          }
      } // each row is turned so that its points lie next to those of the row before
    const G = [];
    for (let j = 0; j < f.ny; j += 2)
      for (let i = 0; i < f.nx; i += 2)
        if (f.D[j * f.nx + i] > ins + 0.4 * c) {
          const p = [f.x0 + i * f.h, f.y0 + j * f.h],
            d = near(p);
          if (d > 0.8 * c) G.push([p, d]);
        }
    while (G.length) {
      let b = 0;
      G.forEach((q, i) => {
        if (q[1] > G[b][1]) b = i;
      });
      if (G[b][1] <= 0.8 * c) break;
      const p = G[b][0],
        v = V.length;
      sow(p);
      for (const z of V.slice(v)) for (const q of G) q[1] = min(q[1], dist(z, q[0]));
      if (V.length == v || G_.length > 1)
        G.splice(
          G.findIndex(q => q[0] == p),
          1,
        );
    } // and a point wherever there is still room for one
    if (V.length < 3 || V.length > 9000) return null;
    const mid = (...L) => [0, 1].map(k => L.reduce((s, i) => s + V[i][k], 0) / L.length),
      clearOf = (a, b) => {
        const n = ceil(dist(V[a], V[b]) / (0.4 * c));
        if (n > 7) return false;
        for (let i = 1; i < n; i++) if (!reg.has(lerp(V[a], V[b], i / n))) return false;
        return true;
      },
      T = delaunay(V).filter(
        t => reg.has(mid(...t)) && clearOf(t[0], t[1]) && clearOf(t[1], t[2]) && clearOf(t[2], t[0]),
      ),
      E = new Map(),
      two = [];
    T.forEach((t, i) =>
      t.forEach((a, k) => {
        const b = t[(k + 1) % 3],
          e = a < b ? a * 65536 + b : b * 65536 + a,
          l = E.get(e);
        l ? l.push([i, k]) : E.set(e, [[i, k]]);
      }),
    );
    for (const L of E.values())
      if (L.length == 2) {
        const [[i, k], [j, m]] = L,
          Q = [T[i][k], T[j][(m + 2) % 3], T[i][(k + 1) % 3], T[i][(k + 2) % 3]];
        let w = 0;
        for (let z = 0; z < 4; z++) {
          const u = V[Q[(z + 3) % 4]],
            v = V[Q[z]],
            x = V[Q[(z + 1) % 4]];
          w = max(w, abs(turn(atan2(u[1] - v[1], u[0] - v[0]) - atan2(x[1] - v[1], x[0] - v[0])) - PI / 2));
        }
        two.push([w, i, j, Q]);
      }
    two.sort((a, b) => a[0] - b[0]);
    const used = new Set(),
      F = [],
      by = new Map(two.map(e => [min(e[1], e[2]) * 65536 + max(e[1], e[2]), e])),
      at_ = p => {
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++)
            for (const q of H.get(cell(p) + x * 65537 + y) || []) if (dist(p, q) < 0.12 * c) return V.indexOf(q);
        return -1;
      },
      tri = new Map(
        T.map((t, i) => [
          t
            .slice()
            .sort((a, b) => a - b)
            .join(),
          i,
        ]),
      ),
      turned = G_.slice(1).map(g => {
        const P = V.map(p => at_(g(p)));
        return i => {
          const k = tri.get(
            T[i]
              .map(v => P[v])
              .sort((a, b) => a - b)
              .join(),
          );
          return k == null ? -1 : k;
        };
      });
    for (const [w, i, j] of two) {
      if (w > 1.05) break;
      if (used.has(i) || used.has(j)) continue;
      const all = new Set([min(i, j) * 65536 + max(i, j)]);
      for (const g of turned) {
        const a = g(i),
          b = g(j);
        if (a >= 0 && b >= 0) all.add(min(a, b) * 65536 + max(a, b));
      }
      const L = [...all].map(k => by.get(k)),
        S = L.flatMap(e => (e ? [e[1], e[2]] : [i, i]));
      if (all.size > 1 && (new Set(S).size < S.length || S.some(k => used.has(k)))) continue;
      for (const e of L) {
        used.add(e[1]);
        used.add(e[2]);
        F.push(e[3]);
      }
    }
    T.forEach((t, i) => {
      if (!used.has(i)) F.push(t);
    });
    if (note) Object.assign(note, { dots: V, tris: T, cells: F.map(q => q.slice()) });
    if (!F.length) return null; // the best pairs first
    for (let g = 0; g < 60; g++) {
      const { pinch } = borderOf(F);
      if (pinch == null) break;
      const i = F.findIndex(q => q.includes(pinch));
      F.splice(i, 1);
      if (!F.length) return null;
    }
    const id = new Map(),
      S = new Set(),
      num = i => {
        let v = id.get(i);
        if (v == null) id.set(i, (v = net.v(V[i])));
        return v;
      };
    for (const q of F)
      q.forEach((a, k) => {
        const x = num(a),
          y = num(q[(k + 1) % q.length]),
          e = x < y ? x + '_' + y : y + '_' + x;
        if (!S.has(e)) {
          S.add(e);
          net.e(x, y);
        }
      });
    const { nx } = borderOf(F),
      loops = [],
      rest = new Set(nx.keys());
    while (rest.size) {
      const s = rest.values().next().value,
        l = [];
      let i = s;
      do {
        l.push(id.get(i));
        rest.delete(i);
        i = nx.get(i);
      } while (i != null && i != s && rest.has(i));
      loops.push(l);
    }
    return { has: reg.has, loops };
  }

  /* ---------- even cells: every face is drawn towards a regular polygon, while the border slides along the outline ---------- */
  function facets(net, v0, e0, has) {
    // the faces of the part of the net that begins at v0 and e0, and how far each one is from regular
    const V = net.V,
      c = net.c,
      F = faces(V, net.E.slice(e0)).list.filter(
        f =>
          f.area > 0 &&
          f.v.length > 2 &&
          (!has ||
            f.area < 1.6 * c * c ||
            has([
              f.v.reduce((s, v) => s + V[v][0], 0) / f.v.length,
              f.v.reduce((s, v) => s + V[v][1], 0) / f.v.length,
            ])),
      );
    let A = 0,
      S = 0;
    for (const f of F) {
      A += f.area;
      S += f.v.length / (4 * tan(PI / f.v.length));
    }
    const L = sqrt(A / (S || 1)),
      T = [],
      shape = k =>
        T[k] ||
        (T[k] = Array.from({ length: k }, (_, j) => {
          const r = L / (2 * sin(PI / k)),
            a = (TAU * j) / k;
          return [cos(a) * r, sin(a) * r];
        }));
    const aim = (f, X, G) => {
      const k = f.v.length,
        t = shape(k);
      let x = 0,
        y = 0,
        a = 0,
        b = 0,
        d = 0;
      for (const v of f.v) {
        x += X[v][0] / k;
        y += X[v][1] / k;
      }
      for (let j = 0; j < k; j++) {
        const p = X[f.v[j]],
          u = p[0] - x,
          w = p[1] - y;
        a += u * t[j][0] + w * t[j][1];
        b += w * t[j][0] - u * t[j][1];
      }
      const m = hypot(a, b) || 1;
      a /= m;
      b /= m;
      for (let j = 0; j < k; j++) {
        const v = f.v[j],
          p = x + t[j][0] * a - t[j][1] * b,
          q = y + t[j][0] * b + t[j][1] * a;
        d += (X[v][0] - p) ** 2 + (X[v][1] - q) ** 2;
        if (G) {
          G[v][0] += p;
          G[v][1] += q;
          G[v][2]++;
        }
      }
      return sqrt(d / k) / L;
    };
    return { F, L, aim };
  }
  const rough = (net, v0, e0) => {
    const { F, aim } = facets(net, v0, e0);
    return F.length ? max(...F.map(f => aim(f, net.V))) : 1;
  };
  function even(net, v0, e0, reg, c) {
    const pin = new Set(),
      like = likeness(reg, c).S;
    for (let g = 0; g < 5; g++) {
      slack(net, v0, e0, reg, c, pin);
      if (g == 4 || !tidy(net, v0, e0, reg, c, pin, like)) break;
    }
    const { to } = border(facets(net, v0, e0, reg.has).F),
      loops = [];
    while (to.size) {
      const s = to.keys().next().value,
        l = [];
      let i = s;
      do {
        l.push(i);
        const L = to.get(i),
          n = L.pop();
        if (!L.length) to.delete(i);
        i = n;
      } while (i != s && to.has(i));
      if (l.length > 2) loops.push(l);
    }
    if (loops.length) reg.mesh.loops = loops;
  }
  function border(F) {
    // the sides that only one face has, the face on their left: to[a] = [b], and back[b] = [a]
    const D = new Set(),
      to = new Map(),
      back = new Map(),
      K = (a, b) => a * 1048576 + b;
    for (const f of F) f.v.forEach((a, i) => D.add(K(a, f.v[(i + 1) % f.v.length])));
    for (const f of F)
      f.v.forEach((a, i) => {
        const b = f.v[(i + 1) % f.v.length];
        if (D.has(K(b, a))) return;
        (to.get(a) || to.set(a, []).get(a)).push(b);
        (back.get(b) || back.set(b, []).get(b)).push(a);
      });
    return { to, back };
  }
  const cornersOf = (reg, c) =>
    reg.loops.flatMap(r =>
      r.corners
        .filter(q => {
          const a = r.dir(q - c * 0.25, c * 0.2),
            e = r.dir(q + c * 0.25, c * 0.2);
          return dev(atan2(a[1], a[0]) - atan2(e[1], e[0])) > 0.45;
        })
        .map(q => ({ r, u: q, p: insetPoint(r, q, 0.28 * c, c) })),
    );
  function tidy(net, v0, e0, reg, c, pin, like) {
    // places where a cell stays too narrow for a band: join two corners, or take out one side; and the same wherever the shape looks the same
    const V = net.V,
      E = net.E.slice(e0),
      { F, L } = facets(net, v0, e0, reg.has),
      { to, back } = border(F),
      nb = new Map(),
      into = new Map(),
      out = new Set(),
      busy = new Set(),
      key = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
    if (F.length < 4) return false;
    let any = false;
    for (const [a, b] of E) {
      (nb.get(a) || nb.set(a, []).get(a)).push(b);
      (nb.get(b) || nb.set(b, []).get(b)).push(a);
    }
    const fast = new Set(),
      cor = cornersOf(reg, c);
    for (const v of to.keys()) if (cor.some(t => dist(t.p, V[v]) < 0.03 * c)) fast.add(v);
    const jobs = E.map(([a, b]) => [dist(V[a], V[b]) / 0.55, a, b]);
    for (const f of F) {
      const n = f.v.length,
        p = f.v.map(v => V[v]);
      if (n == 4) for (const i of [0, 1]) jobs.push([dist(p[i], p[i + 2]) / 0.62, f.v[i], f.v[i + 2]]);
      if (n == 3) {
        let m = 0;
        for (const i of [1, 2]) if (dist(p[i], p[(i + 1) % 3]) > dist(p[m], p[(m + 1) % 3])) m = i;
        jobs.push([(2 * f.area) / dist(p[m], p[(m + 1) % 3]) / 0.42, f.v[m], f.v[(m + 1) % 3], f.v[(m + 2) % 3]]);
      }
    }
    const cell = p => floor(p[0] / c) * 65537 + floor(p[1] / c),
      H = new Map(),
      find = p => {
        for (let x = -1; x < 2; x++)
          for (let y = -1; y < 2; y++)
            for (const v of H.get(cell(p) + x * 65537 + y) || []) if (dist(V[v], p) < 0.12 * c) return v;
        return null;
      },
      name = j => key(j[1], j[2]) + '/' + j[3],
      todo = jobs.filter(j => j[0] < L).sort((p, q) => p[0] - q[0]);
    if (!todo.length) return false;
    if (like.length > 1)
      for (const v of nb.keys()) {
        const k = cell(V[v]),
          l = H.get(k);
        l ? l.push(v) : H.set(k, [v]);
      }
    const can = new Map(jobs.map(j => [name(j), j])),
      next = (a, b) => to.has(a) && (to.get(a).includes(b) || back.get(a).includes(b)),
      P0 = V.slice(),
      mean = L => [0, 1].map(k => L.reduce((s, v) => s + P0[v][k], 0) / L.length);
    const cut = L => {
      const n = new Map();
      for (const [, a, b, x] of L) {
        if (next(a, b) && to.has(x)) return false;
        for (const v of [a, b]) n.set(v, (n.get(v) || 0) + 1);
      }
      for (const [v, k] of n) if (nb.get(v).length - k < 2) return false;
      L.forEach(j => out.add(key(j[1], j[2])));
      return true;
    }; // a flat triangle loses its longest side
    const join = L => {
      const S = [];
      for (const [, a, b] of L) {
        const T = S.filter(s => s.has(a) || s.has(b)),
          n = new Set([a, b]);
        T.forEach(s => {
          s.forEach(v => n.add(v));
          S.splice(S.indexOf(s), 1);
        });
        S.push(n);
      }
      const W = S.map(s => [...s]);
      if (W.some(w => w.length > 8 || w.filter(v => fast.has(v)).length > 1)) return false;
      for (const w of W) {
        const r = w.filter(v => to.has(v)),
          f = w.find(v => fast.has(v)),
          z = f != null ? f : w[w.length - 1];
        V[z] = f != null ? V[f] : mean(r.length ? r : w);
        for (const v of w) if (v != z) into.set(v, z);
        if (w.some(v => pin.has(v)) || (r.length > 1 && r.some(v => !r.some(u => u != v && next(u, v))))) pin.add(z);
      }
      return true;
    }; // across a narrow neck the two borders meet in one point
    for (const j of todo) {
      const flat = j[3] != null,
        seen = new Set([name(j)]),
        G = [j];
      for (const g of like.slice(1)) {
        const [a, b, x] = [1, 2, 3].map(k => (j[k] == null ? undefined : find(g(P0[j[k]])))),
          q = a == null || b == null || a == b ? null : can.get(name([0, a, b, x]));
        if (q && !seen.has(name(q))) {
          seen.add(name(q));
          G.push(q);
        }
      }
      const free = L => L.every(q => q.slice(1).every(v => v == null || !busy.has(v))),
        go = L => free(L) && (flat ? cut : join)(L),
        done = go(G) ? G : G.length > 1 && go([j]) ? [j] : null;
      if (!done) continue;
      for (const q of done)
        for (const v of q.slice(1))
          if (v != null) {
            busy.add(v);
            for (const w of nb.get(v)) busy.add(w);
          }
      any = true;
    }
    if (!any) return false;
    const now = v => (into.has(v) ? into.get(v) : v),
      S = new Set(),
      O = [];
    for (const [p, q] of E) {
      const a = now(p),
        b = now(q),
        k = key(a, b);
      if (a != b && !S.has(k) && !out.has(key(p, q))) {
        S.add(k);
        O.push([a, b]);
      }
    }
    net.E.splice(e0, E.length, ...O);
    return true;
  }
  function slack(net, v0, e0, reg, c, pin) {
    const V = net.V,
      ins = 0.28 * c,
      { F, L, aim } = facets(net, v0, e0, reg.has);
    if (F.length < 2) return;
    const X = V.map((p, i) => (i >= v0 ? [p[0], p[1]] : p)),
      { to, back } = border(F),
      home = [],
      turns = cornersOf(reg, c);
    for (const [v, l] of to) {
      if (l.length > 1 || pin.has(v)) {
        home[v] = { pin: true };
        continue;
      }
      const t = turns.find(t => dist(t.p, V[v]) < 0.03 * c);
      if (t) {
        home[v] = { r: t.r, u: t.u, pin: true };
        continue;
      }
      let b = null;
      for (const r of reg.loops)
        for (let i = 1; i < r.P.length; i++) {
          const q = segDist(V[v], r.P[i - 1], r.P[i]);
          if (!b || q[0] < b.d) b = { d: q[0], u: r.L[i - 1] + q[1] * (r.L[i] - r.L[i - 1]), r };
        }
      b.pin = b.d > 0.95 * c;
      b.go = 0;
      home[v] = b;
    } // the corners of the outline stay where they are
    for (let g = 0; g < 60; g++) {
      const G = X.map((_, i) => (i >= v0 ? [0, 0, 0] : null));
      for (const f of F) aim(f, X, G);
      let far = 0;
      for (let v = v0; v < X.length; v++) {
        const q = G[v],
          h = home[v];
        if (!q[2]) continue;
        const x = q[0] / q[2] - X[v][0],
          y = q[1] / q[2] - X[v][1];
        if (!h) {
          const p = [X[v][0] + 0.8 * x, X[v][1] + 0.8 * y];
          if (!reg.has(p)) continue;
          far = max(far, abs(x), abs(y));
          X[v] = p;
          continue;
        }
        if (h.pin) continue;
        const d = h.r.dir(h.u, 0.15 * c);
        h.go = clamp((x * d[0] + y * d[1]) * 0.8, -0.3 * c, 0.3 * c);
      }
      const move = [];
      for (const [v, [n]] of to) {
        const h = home[v];
        if (h.pin || !h.go) continue;
        const o = home[h.go > 0 ? n : back.get(v)[0]],
          W = h.r.W;
        let room = Infinity;
        if (o.r == h.r) {
          room = (h.go > 0 ? o.u - h.u : h.u - o.u) % W;
          if (room < 0) room += W;
        }
        move.push([v, Math.sign(h.go) * min(abs(h.go), max(0, room - 0.3 * L) * 0.48)]);
      } // its neighbour may come nearer by as much
      for (const [v, d] of move) {
        const h = home[v];
        far = max(far, abs(d));
        const u = (((h.u + d) % h.r.W) + h.r.W) % h.r.W,
          p = insetPoint(h.r, u, ins, c);
        if (!reg.has(p)) continue;
        h.u = u;
        X[v] = p;
      }
      if (far < 0.004 * c) break;
    }
    for (let v = v0; v < X.length; v++) V[v] = X[v];
  }

  /* ---------- lines ---------- */
  function lineNet(net, lines, c, ratio, tip, regs) {
    let cv = [];
    for (const o of lines) {
      const k = curve(o, c / 8);
      if (!k || k.W < c * 0.25) continue;
      if (o.raw) {
        plainLine(net, k, c * ratio);
        continue;
      }
      let n = clamp(round(o.n || 4), 2, 10);
      cv.push({ k, n, r: n >> 1, odd: n % 2 == 1, free: o.free });
    }
    const all = cv.slice(),
      regAt = p => regs.find(r => r.has(p)),
      inReg = p => !!regAt(p);
    const cut = []; // keep only what lies outside filled shapes; remember where it was cut
    for (const o of cv) {
      const P = o.k.P,
        I = o.free ? [] : P.map(regAt);
      if (!regs.length || !I.some(Boolean)) {
        cut.push(o);
        continue;
      } // a free line stays inside a shape of its own
      const edge = (a, b) => {
        for (let g = 0; g < 14; g++) {
          const m = lerp(a, b, 0.5);
          if (inReg(m)) b = m;
          else a = m;
        }
        return a;
      };
      const n = o.k.closed ? P.length - 1 : P.length,
        st = o.k.closed ? I.findIndex((x, i) => x && !I[(i + 1) % n]) : 0;
      if (st < 0) continue;
      let run = null,
        K = null,
        d0 = false;
      const cset = new Set(o.k.corners.map(s => o.k.seg(s + 1e-6)));
      const done = d1 => {
        if (run && run.length > 1) {
          const q = new Curve(run, false, K);
          if (q.W > c * 0.8) cut.push({ ...o, k: q, odd: false, r: (o.n + 1) >> 1, dock0: d0, dock1: d1 });
        }
        run = null;
      };
      for (let j = 0; j < n + (o.k.closed ? 1 : 0); j++) {
        const i = (st + j) % n,
          p = P[i];
        if (I[i]) {
          if (run) {
            run.push(edge(run[run.length - 1], p));
            done(!!I[i].mesh);
          }
        } else {
          if (!run) {
            const q = (i - 1 + n) % n;
            const at = (j > 0 || o.k.closed) && I[q];
            d0 = !!(at && at.mesh);
            run = at ? [edge(p, P[q])] : [];
            K = [];
          }
          if (cset.has(i)) K.push(run.length);
          run.push(p);
        }
      }
      done(false);
    }
    cv = cut;
    if (!cv.length) return;
    for (const o of cv)
      if (o.odd) {
        const w = q => (q.r * c) / 2 + 0.35 * c;
        o.solo =
          o.k.closed &&
          (o.free || !regs.some(r => r.loops.length && o.k.P.some(inReg))) &&
          !cv.some(q => q != o && q.k.P.some(p => distTo(o.k.P, p) < w(o) + w(q))) &&
          selfClear(o.k, w(o) * 2);
        if (!o.solo) {
          o.r = (o.n + 1) >> 1;
        }
      }
    const loose = cv.filter(o => !o.solo);
    cv.filter(o => o.solo).forEach(o => oddRing(net, o, c, ratio));
    joinEnds(loose, c);
    const ev = meetings(loose, c);
    trimStubs(loose, ev, c);
    const nodes = cluster(
        loose,
        ev.filter(e => e.r.some(([i, s]) => s >= loose[i].lo - 0.01 && s <= loose[i].hi + 0.01)),
        c,
      ),
      pieces = [];
    loose.forEach((o, i) => {
      const pass = (o.pass = (o.pass || []).sort((a, b) => a.s0 - b.s0));
      for (const s of o.k.corners) {
        if (
          (!o.k.closed && (s < o.lo + 0.4 * c || s > o.hi - 0.4 * c)) ||
          pass.some(q => {
            const z = c * max(0.9, 0.5 * o.r + 0.4);
            return (s > q.s0 - z && s < q.s1 + z) || (o.k.closed && (s - o.k.W > q.s0 - z || s + o.k.W < q.s1 + z));
          })
        )
          continue;
        const N = { p: o.k.at(s), arms: [] };
        nodes.push(N);
        pass.push({ s0: s, s1: s, N });
      }
      pass.sort((a, b) => a.s0 - b.s0);
      for (let j = pass.length - 1; j > 0; j--)
        if (pass[j].s0 - pass[j - 1].s1 < 0.6 * c && pass[j].N.arms.length == 0 && !pass[j].N.multi) pass.splice(j, 1);
      const go = (a, b, A, B) => {
        const len = b - a;
        if ((len < 0.5 * c && !(A.dock || B.dock)) || (A == B && len < 3 * c)) return;
        const p = { o, a, len, A, B, r: o.r };
        pieces.push(p);
        A.arms.push({ p, end: 0 });
        B.arms.push({ p, end: 1 });
      };
      if (o.k.closed) {
        if (!pass.length) {
          loopLadder(net, o, c, ratio);
          return;
        }
        pass.forEach((q, j) => {
          const z = pass[(j + 1) % pass.length];
          go(q.s1, z.s0 + (j + 1 < pass.length ? 0 : o.k.W), q.N, z.N);
        });
      } else {
        const E = (s, dock) => {
          const N = { p: o.k.at(s), arms: [], end: true, dock };
          nodes.push(N);
          return N;
        };
        let s = o.lo,
          N = null;
        if (!pass.length || pass[0].s0 - o.lo > 0.5 * c || o.dock0) N = E(o.lo, o.dock0);
        for (const q of pass) {
          if (N) go(s, q.s0, N, q.N);
          s = q.s1;
          N = q.N;
        }
        if (o.hi - s > 0.5 * c || o.dock1) {
          if (N) go(s, o.hi, N, E(o.hi, o.dock1));
        }
      }
    });
    for (const p of pieces)
      p.pt = s => {
        const o = p.o.k,
          w = x => (x < 1 ? (1 - x) * (1 - x) * (1 + 2 * x) : 0),
          R = 1.6 * c,
          q = o.at(p.a + s),
          wa = w(s / R),
          wb = w((p.len - s) / R),
          z = q.slice();
        if (wa) {
          const g = o.at(p.a);
          z[0] += (p.A.p[0] - g[0]) * wa;
          z[1] += (p.A.p[1] - g[1]) * wa;
        }
        if (wb) {
          const g = o.at(p.a + p.len);
          z[0] += (p.B.p[0] - g[0]) * wb;
          z[1] += (p.B.p[1] - g[1]) * wb;
        }
        return z;
      };
    for (const N of nodes)
      for (const a of N.arms) {
        const p = a.p,
          d = min(p.len / 2, c * max(0.9, 0.55 * p.r)),
          q = p.pt(a.end ? p.len - d : d);
        a.N = N;
        a.r = p.r;
        a.g = atan2(q[1] - N.p[1], q[0] - N.p[0]);
        a.t = 0;
        a.S = null;
      }
    for (const N of nodes) if (N.arms.length) joint(net, N, c, tip, regs);
    for (const p of pieces) {
      const A = p.A.arms.find(a => a.p == p && a.end == 0),
        B = p.B.arms.find(a => a.p == p && a.end == 1);
      if (!A.S || !B.S) continue;
      const r = p.r,
        free = p.len - A.t - B.t,
        SB = B.S.slice().reverse();
      if (free < 0.45 * c) {
        // two meetings that reach as far as one another; when that is still a long way, the rails go there in steps
        const V = net.V,
          m = max(1, round(max(...A.S.map((v, j) => dist(V[v], V[SB[j]]))) / (1.25 * c * ratio)));
        let prev = A.S;
        if (m > 1) {
          const near = S => {
              const z = [0, 1].map(k => S.reduce((s, v) => s + V[v][k], 0) / S.length);
              let b = 0,
                d = Infinity;
              for (let i = 0; i <= 40; i++) {
                const e = dist(p.pt((p.len * i) / 40), z);
                if (e < d) {
                  d = e;
                  b = (p.len * i) / 40;
                }
              }
              return b;
            },
            a = near(A.S),
            b = near(SB),
            u = p.pt(a),
            w = p.pt(b);
          for (let q = 1; q < m; q++) {
            const t = q / m,
              x = p.pt(a + (b - a) * t),
              row = A.S.map((v, j) =>
                net.v([0, 1].map(k => x[k] + (V[v][k] - u[k]) * (1 - t) + (V[SB[j]][k] - w[k]) * t)),
              );
            net.chain(row);
            for (let j = 0; j < r; j++) net.e(prev[j], row[j]);
            prev = row;
          }
        }
        for (let j = 0; j < r; j++) net.e(prev[j], SB[j]);
        continue;
      }
      const m = max(1, round(free / (c * ratio)));
      let prev = A.S;
      for (let q = 1; q < m; q++) {
        const s = A.t + (free * q) / m,
          w = min(0.35 * c, s, p.len - s),
          a = p.pt(s - w),
          b = p.pt(s + w),
          d = unit([b[0] - a[0], b[1] - a[1]]),
          n = left(d),
          x = p.pt(s),
          k = bend(p.pt, s, p.len, c),
          row = [];
        for (let j = 0; j < r; j++) {
          let o = (j - (r - 1) / 2) * c;
          if (o * k > 0.72) o = 0.72 / k;
          const L = o > 0;
          let lim = Infinity;
          for (const [arm, t, lf] of [
            [A, s, L],
            [B, p.len - s, !L],
          ]) {
            const g = lf ? arm.gl : arm.gr;
            if (g != null && g < 1.4) lim = min(lim, max(0.16 * c, t * tan(g / 2) * 0.9));
          }
          o = clamp(o, -lim, lim);
          row.push(net.v(add(x, n, o)));
        }
        net.chain(row);
        for (let j = 0; j < r; j++) net.e(prev[j], row[j]);
        prev = row;
      }
      for (let j = 0; j < r; j++) net.e(prev[j], SB[j]);
    }
  }
  function plainLine(net, k, step) {
    // last resort where there is no room for a ladder: one chain along the line, planarize ties it to the rest
    const S = [0, ...k.corners.filter(s => s > 0 && s < k.W), k.W],
      I = [];
    for (let i = 1; i < S.length; i++) {
      const m = max(1, round((S[i] - S[i - 1]) / step));
      for (let j = 0; j < m; j++) I.push(net.v(k.at(S[i - 1] + ((S[i] - S[i - 1]) * j) / m)));
    }
    I.push(k.closed ? I[0] : net.v(k.at(k.W)));
    net.chain(I);
  }
  function missing(net, lines, c, regs) {
    // lines that ended up with nothing on them, because everything near them shrank into one meeting point
    const h = new Hash(c);
    net.E.forEach(([a, b], i) => h.put(net.V[a], net.V[b], i));
    for (const q of net.hubs || []) q.teeth.forEach(t => h.put(net.V[t.v], net.V[t.v], -1));
    return lines.filter(o => {
      const k = curve(o, c / 4);
      if (!k || k.W < c * 0.25) return false;
      const lim = ((o.n || 4) / 4 + 0.8) * c,
        m = max(2, ceil(k.W / (c / 2)));
      let bad = 0;
      for (let i = 0; i <= m; i++) {
        const p = k.at((k.W * i) / m);
        if (regs.some(r => r.has(p))) continue;
        let ok = false;
        for (const e of h.near([p[0] - lim, p[1] - lim], [p[0] + lim, p[1] + lim]))
          if (e < 0 || segDist(p, net.V[net.E[e][0]], net.V[net.E[e][1]])[0] < lim) {
            ok = true;
            break;
          }
        if (!ok) bad++;
      }
      return bad > 0.06 * (m + 1);
    });
  }
  const selfClear = (k, w) => {
    const P = k.P,
      L = k.L;
    for (let i = 0; i < P.length - 1; i += 4)
      for (let j = i + 4; j < P.length - 1; j += 4) {
        const d = min(L[j] - L[i], k.W - L[j] + L[i]);
        if (d > 2.2 * w && dist(P[i], P[j]) < w * 0.92) return false;
      }
    return true;
  };
  function bend(pt, s, len, c) {
    const h = min(0.5 * c, s, len - s);
    if (h < 1e-3) return 0;
    const a = pt(s - h),
      b = pt(s),
      d = pt(s + h);
    let t = atan2(d[1] - b[1], d[0] - b[0]) - atan2(b[1] - a[1], b[0] - a[0]);
    t = turn(t + PI) - PI;
    return t / h;
  } // signed curvature, + = turns left
  function balanced(m) {
    return m >= 11 ? 4 * round(m / 4) : m >= 5 ? 2 * round(m / 2) : max(3, round(m));
  }
  function loopLadder(net, o, c, ratio) {
    const k = o.k,
      r = o.r,
      m = balanced(k.W / (c * ratio)),
      rows = [];
    for (let q = 0; q < m; q++) {
      const s = (k.W * q) / m,
        n = left(k.dir(s, 0.3 * c)),
        x = k.at(s),
        b = bend(u => k.at(u - 1e4 * k.W + s), 1e4 * k.W, 2e4 * k.W, c),
        row = [];
      for (let j = 0; j < r; j++) {
        let e = (j - (r - 1) / 2) * c;
        if (e * b > 0.72) e = 0.72 / b;
        row.push(net.v(add(x, n, e)));
      }
      net.chain(row);
      rows.push(row);
    }
    rows.forEach((row, q) => row.forEach((v, j) => net.e(v, rows[(q + 1) % m][j])));
  }
  function oddRing(net, o, c, ratio) {
    // odd strand counts: the teeth on the inside share one far vertex
    const k = o.k,
      cc = areaOf(k.P) > 0 ? 1 : -1,
      r = (o.n - 1) >> 1,
      d = c / 2,
      S = [],
      cor = k.corners.slice().sort((a, b) => a - b);
    if (cor.length)
      cor.forEach((a, i) => {
        const e = i + 1 < cor.length ? cor[i + 1] : cor[0] + k.W,
          m = max(1, round((e - a) / (c * ratio)));
        for (let j = 0; j < m; j++) S.push([a + ((e - a) * j) / m, j == 0]);
      });
    else {
      const m = balanced(k.W / (c * ratio));
      for (let j = 0; j < m; j++) S.push([(k.W * j) / m, false]);
    }
    while (S.length < 3) S.push([(k.W * S.length) / 3, false]);
    S.sort((a, b) => a[0] - b[0]);
    const rows = S.map(([s, q]) => {
      let n;
      if (q) {
        const a = left(k.dir(s - 0.2 * c, 0.12 * c)),
          b = left(k.dir(s + 0.2 * c, 0.12 * c));
        n = unit([a[0] + b[0], a[1] + b[1]]);
        const z = max(0.6, n[0] * a[0] + n[1] * a[1]);
        n = [n[0] / z, n[1] / z];
      } else n = left(k.dir(s, 0.3 * c));
      n = [n[0] * cc, n[1] * cc];
      const x = k.at(s),
        off = i => add(x, n, (i - (o.n - 2) / 2) * d),
        row = [];
      for (let j = 0; j < r; j++) row.push(net.v(off(2 * j)));
      net.chain(row);
      row.m = off(o.n - 2);
      row.n = unit(n);
      return row;
    });
    const hub = net.v([k.P.reduce((s, p) => s + p[0], 0) / k.P.length, k.P.reduce((s, p) => s + p[1], 0) / k.P.length]);
    (net.hubs = net.hubs || []).push({
      hub,
      teeth: (cc > 0 ? rows : rows.slice().reverse()).map(w => ({ v: w[r - 1], m: w.m, T: w.n })),
    });
    rows.forEach((row, q) => row.forEach((v, j) => net.e(v, rows[(q + 1) % rows.length][j])));
  }
  function joinEnds(cv, c) {
    // an end that stops just short of a line is pulled onto it
    for (let pass = 0; pass < 2; pass++)
      cv.forEach((o, i) => {
        if (o.k.closed) return;
        for (const e of [0, 1]) {
          if (e ? o.dock1 : o.dock0) continue;
          const s = e ? o.k.W : 0,
            p = o.k.at(s);
          let bd = Infinity,
            bp = null;
          cv.forEach((q, j) => {
            const lim = ((q.r - 1) / 2) * c + 0.85 * c,
              Q = q.k;
            for (let g = 1; g < Q.P.length; g++) {
              if (i == j && abs(Q.L[g] - s) < 4 * c) continue;
              const z = segDist(p, Q.P[g - 1], Q.P[g]);
              if (z[0] < lim && z[0] < bd) {
                let x = lerp(Q.P[g - 1], Q.P[g], z[1]);
                const u = Q.L[g - 1] + z[1] * (Q.L[g] - Q.L[g - 1]);
                if (!Q.closed) {
                  if (u < 0.9 * c) x = Q.P[0];
                  else if (u > Q.W - 0.9 * c) x = Q.P[Q.P.length - 1];
                }
                bd = z[0];
                bp = x;
              }
            }
          });
          if (bp && dist(bp, p) > 0.5) {
            const P = o.k.P.slice(),
              cr = o.k.corners.map(x => o.k.seg(x + 1e-6));
            if (e) P.push(bp);
            else {
              P.unshift(bp);
              for (let a = 0; a < cr.length; a++) cr[a]++;
            }
            o.k = new Curve(P, false, cr);
          }
        }
      });
  }
  function meetings(cv, c) {
    const h = new Hash(c / 3),
      S = [],
      ev = [];
    cv.forEach((o, i) => {
      const P = o.k.P;
      for (let g = 1; g < P.length; g++) S.push([i, g, P[g - 1], P[g]]);
    });
    S.forEach((s, n) => h.put(s[2], s[3], n));
    S.forEach((s, n) => {
      for (const m of h.near(s[2], s[3])) {
        if (m <= n) continue;
        const q = S[m];
        if (q[0] == s[0]) {
          const k = cv[s[0]].k,
            d = abs(q[1] - s[1]);
          if (d < 3 || (k.closed && d > k.P.length - 4)) continue;
        }
        const z = hit(s[2], s[3], q[2], q[3]);
        if (z) {
          const at = (x, t) => cv[x[0]].k.L[x[1] - 1] + t * (cv[x[0]].k.L[x[1]] - cv[x[0]].k.L[x[1] - 1]);
          ev.push({
            p: lerp(s[2], s[3], z[0]),
            r: [
              [s[0], at(s, z[0])],
              [q[0], at(q, z[1])],
            ],
          });
        }
      }
    });
    cv.forEach((o, i) => {
      if (o.k.closed) return;
      for (const e of [0, 1]) {
        const s = e ? o.k.W : 0,
          p = o.k.at(s);
        cv.forEach((q, j) => {
          for (let g = 1; g < q.k.P.length; g++) {
            if (i == j && abs(q.k.L[g] - s) < 3 * c) continue;
            const z = segDist(p, q.k.P[g - 1], q.k.P[g]);
            if (z[0] < 0.6) {
              ev.push({
                p,
                r: [
                  [i, s],
                  [j, q.k.L[g - 1] + z[1] * (q.k.L[g] - q.k.L[g - 1])],
                ],
              });
              break;
            }
          }
        });
      }
    });
    return ev;
  }
  function trimStubs(cv, ev, c) {
    cv.forEach((o, i) => {
      o.lo = 0;
      o.hi = o.k.W;
      if (o.k.closed) return;
      for (const e of ev)
        e.r.forEach(([a, s], x) => {
          if (a != i) return;
          const other = cv[e.r[1 - x][0]],
            z = ((other.r - 1) / 2) * c + 0.85 * c;
          if (!o.dock0 && s < z && s < o.k.W / 2) o.lo = max(o.lo, s);
          if (!o.dock1 && o.k.W - s < z && s > o.k.W / 2) o.hi = min(o.hi, s);
        });
    });
  }
  function cluster(cv, ev, c) {
    const n = ev.length,
      f = ev.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      },
      z = e => c * max(0.8, 0.5 * max(...e.r.map(([i]) => cv[i].r)) + 0.3);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) if (dist(ev[i].p, ev[j].p) < max(z(ev[i]), z(ev[j]))) f[find(i)] = find(j);
    const G = new Map();
    ev.forEach((e, i) => {
      const r = find(i);
      (G.get(r) || G.set(r, []).get(r)).push(e);
    });
    const out = [];
    for (const g of G.values()) {
      const N = {
          p: [g.reduce((s, e) => s + e.p[0], 0) / g.length, g.reduce((s, e) => s + e.p[1], 0) / g.length],
          arms: [],
          multi: true,
        },
        by = new Map();
      for (const e of g)
        for (const [i, s] of e.r) (by.get(i) || by.set(i, []).get(i)).push(clamp(s, cv[i].lo, cv[i].hi));
      out.push(N);
      for (const [i, S] of by) {
        S.sort((a, b) => a - b);
        const o = cv[i],
          gap = 2.4 * z(g[0]);
        let run = [S[0], S[0]];
        const R = [run];
        for (const s of S.slice(1)) {
          if (s - run[1] < gap) run[1] = s;
          else R.push((run = [s, s]));
        }
        if (o.k.closed && R.length > 1 && R[0][0] + o.k.W - R[R.length - 1][1] < gap) {
          const z2 = R.pop();
          R[0] = [z2[0] - o.k.W, R[0][1]];
        }
        for (const r of R) (o.pass = o.pass || []).push({ s0: r[0], s1: r[1], N });
      }
    }
    return out;
  }
  const solve = (a, oa, b, ob) => {
    const na = [-sin(a), cos(a)],
      nb = [-sin(b), cos(b)],
      q = na[0] * nb[1] - na[1] * nb[0];
    return [(oa * nb[1] - ob * na[1]) / q, (na[0] * ob - nb[0] * oa) / q];
  };
  function joint(net, N, c, tip, regs) {
    const A = N.arms.sort((a, b) => turn(a.g) - turn(b.g)),
      k = A.length,
      off = (r, j) => (j - (r - 1) / 2) * c,
      D = g => [cos(g), sin(g)];
    A.forEach((a, i) => {
      if (k > 1) {
        a.gl = turn(A[(i + 1) % k].g - a.g);
        a.gr = turn(a.g - A[(i - 1 + k) % k].g);
        if (k == 2 && a.gl == 0) a.gl = a.gr = PI;
      }
    });
    if (N.dock) {
      const a = A[0];
      if (dock(net, N, a, regs, c)) return;
    }
    if (k == 1) {
      const a = A[0],
        d = D(a.g),
        n = left(d),
        r = a.r,
        L = a.p.len,
        t = r > 1 && tip ? min(0.5 * c, L * 0.2) : 0;
      a.t = t;
      a.S = [];
      for (let j = 0; j < r; j++) a.S.push(net.v(add(add(N.p, d, t), n, off(r, j))));
      net.chain(a.S);
      if (r > 1 && tip) {
        const x = net.v(add(N.p, d, t - 0.72 * c * (1 + (r - 2) * 0.32)));
        a.S.forEach(v => net.e(v, x));
      }
      return;
    }
    // which arms continue one another?
    const mate = new Array(k).fill(-1),
      Q = [];
    for (let i = 0; i < k; i++)
      for (let j = 0; j < i; j++) {
        const d = dev(A[i].g - A[j].g - PI),
          same = A[i].p.o == A[j].p.o;
        if (d < (same ? 0.95 : 0.6)) Q.push([d - (same ? 0.35 : 0), i, j]);
      }
    Q.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of Q)
      if (mate[i] < 0 && mate[j] < 0) {
        mate[i] = j;
        mate[j] = i;
      }
    const X = [];
    A.forEach((a, i) => {
      if (mate[i] < 0) X.push([a]);
      else if (mate[i] > i) X.push([a, A[mate[i]]]);
    });
    const axis = x => (x.length == 1 ? x[0].g : atan2(sin(x[0].g) - sin(x[1].g), cos(x[0].g) - cos(x[1].g))),
      rad = x => max(...x.map(a => a.r));
    const pick = (S, r) =>
      r == S.length
        ? S
        : Array.from({ length: r }, (_, j) => S[clamp(round(((j + 0.5) * S.length) / r - 0.5), 0, S.length - 1)]);
    if (X.length == 1) {
      const x = X[0],
        g = axis(x),
        n = left(D(g)),
        r = rad(x),
        S = [];
      for (let j = 0; j < r; j++) S.push(net.v(add(N.p, n, off(r, j))));
      net.chain(S);
      x[0].S = pick(S, x[0].r);
      x[1].S = pick(S.slice().reverse(), x[1].r);
      return;
    }
    if (X.length == 2 && abs(sin(axis(X[0]) - axis(X[1]))) > 0.5) {
      // two directions: the two ladders share a block of cells
      const a = axis(X[0]),
        b = axis(X[1]),
        ra = rad(X[0]),
        rb = rad(X[1]),
        s = abs(sin(b - a)),
        I = [];
      for (let j = 0; j < ra; j++) {
        I.push([]);
        for (let i = 0; i < rb; i++) {
          const q = solve(a, off(ra, j), b, off(rb, i));
          I[j].push(net.v(add(N.p, q)));
          if (i) net.e(I[j][i - 1], I[j][i]);
          if (j) net.e(I[j - 1][i], I[j][i]);
        }
      }
      const up = sin(a - b) > 0;
      X[0].forEach((m, z) => {
        const i = up == !z ? rb - 1 : 0,
          S = I.map(w => w[i]);
        m.S = pick(z ? S.reverse() : S, m.r);
        m.t = (((rb - 1) / 2) * c) / s;
      });
      const vp = sin(b - a) > 0;
      X[1].forEach((m, z) => {
        const j = vp == !z ? ra - 1 : 0,
          S = I[j].slice();
        m.S = pick(z ? S.reverse() : S, m.r);
        m.t = (((ra - 1) / 2) * c) / s;
      });
      return;
    }
    // three or more directions: nested polygons around the meeting point
    const eq = A.every(a => a.r == A[0].r),
      Z = { v: null },
      mid = () => (Z.v == null ? (Z.v = net.v(N.p)) : Z.v),
      corner = (i, oi, oj) => {
        const a = A[i],
          b = A[(i + 1) % k],
          th = turn(b.g - a.g);
        let x;
        if (abs(sin(th)) < 0.22)
          x =
            th > 2.5 && th < 3.8
              ? [(left(D(a.g))[0] * (oi + oj)) / 2, (left(D(a.g))[1] * (oi + oj)) / 2]
              : [D(a.g + th / 2)[0] * (oi + oj), D(a.g + th / 2)[1] * (oi + oj)];
        else x = solve(a.g, oi, b.g, -oj);
        const l = hypot(x[0], x[1]),
          m = 1.9 * max(oi, oj);
        return add(N.p, x, l > m ? m / l : 1);
      };
    if (A.every(a => a.r == 1)) {
      A.forEach(a => (a.S = [mid()]));
      return;
    }
    const lev = eq ? A[0].r >> 1 : 1,
      ring = [];
    for (let q = 0; q < lev; q++)
      ring.push(
        A.map((a, i) => {
          const b = A[(i + 1) % k],
            oi = max(0, (a.r - 1) / 2 - q) * c,
            oj = max(0, (b.r - 1) / 2 - q) * c;
          return oi || oj ? net.v(corner(i, oi, oj)) : mid();
        }),
      ); // ring[q][i] = corner between arm i and i+1
    A.forEach((a, i) => {
      const p = (i - 1 + k) % k,
        d = D(a.g);
      if (a.r == 1) {
        const x = ring[0][p],
          y = ring[0][i],
          v = net.v(lerp(net.V[x], net.V[y], 0.5));
        net.e(x, v);
        net.e(v, y);
        a.S = [v];
        a.t = max(0, (net.V[v][0] - N.p[0]) * d[0] + (net.V[v][1] - N.p[1]) * d[1]);
        return;
      }
      let rail = new Array(a.r).fill(null);
      if (a.r % 2) rail[a.r >> 1] = mid();
      for (let q = lev - 1; q >= 0; q--) {
        const x = ring[q][p],
          y = ring[q][i],
          w = [];
        for (let j = q; j < a.r - q; j++) {
          const v = j == q ? x : j == a.r - 1 - q ? y : net.v(lerp(net.V[x], net.V[y], (j - q) / (a.r - 1 - 2 * q)));
          w.push(v);
          if (rail[j] != null) net.e(rail[j], v);
          else if (j > q && j < a.r - 1 - q) net.e(mid(), v);
          rail[j] = v;
        }
        net.chain(w);
      }
      a.S = rail;
      a.t = max(0, ...[ring[0][p], ring[0][i]].map(v => (net.V[v][0] - N.p[0]) * d[0] + (net.V[v][1] - N.p[1]) * d[1]));
    });
  }
  function dock(net, N, a, regs, c) {
    // fasten the end of a line to the border of a filled shape
    let best = null,
      bc = Infinity;
    const n = left([cos(a.g), sin(a.g)]),
      r = a.r,
      want = Array.from({ length: r }, (_, j) => add(N.p, n, (j - (r - 1) / 2) * c));
    for (const g of regs)
      for (const l of g.mesh ? g.mesh.loops : []) {
        if (l.length < r + 1) continue;
        for (let i = 0; i < l.length; i++)
          for (const s of [1, -1]) {
            let d = 0;
            for (let j = 0; j < r; j++) d += dist(net.V[l[(i + s * j + l.length * r) % l.length]], want[j]);
            if (d < bc) {
              bc = d;
              best = Array.from({ length: r }, (_, j) => l[(i + s * j + l.length * r) % l.length]);
            }
          }
      }
    if (!best || bc / r > 2.2 * c) return false;
    a.S = best;
    a.t = 0;
    return true;
  }

  /* ---------- make the drawing planar: weld what nearly touches, cut what crosses ---------- */
  function planarize(net) {
    const c = net.c,
      keep = new Set((net.hubs || []).map(h => h.hub));
    let V = net.V,
      E = net.E,
      soft = new Set();
    const weld = tol => {
      const f = V.map((_, i) => i),
        find = i => {
          while (f[i] != i) i = f[i] = f[f[i]];
          return i;
        },
        h = new Hash(tol),
        W = V.map(() => 1),
        used = new Set(E.flat());
      let any = false;
      for (const i of used) {
        const p = V[i];
        for (const j of h.near([p[0] - tol, p[1] - tol], [p[0] + tol, p[1] + tol])) {
          const a = find(i),
            b = find(j);
          if (a != b && dist(V[a], V[b]) < tol) {
            V[b] = lerp(V[b], V[a], W[a] / (W[a] + W[b]));
            W[b] += W[a];
            f[a] = b;
            soft.add(b);
            any = true;
          }
        }
        h.put(p, p, i);
      }
      if (any) {
        E = E.map(([a, b]) => [find(a), find(b)]);
        (net.hubs || []).forEach(q => q.teeth.forEach(t => (t.v = find(t.v))));
      }
      const S = new Set(),
        O = [];
      for (const [a, b] of E) {
        if (a == b) continue;
        const k = a < b ? a * 1e6 + b : b * 1e6 + a;
        if (!S.has(k)) {
          S.add(k);
          O.push([a, b]);
        }
      }
      E = O;
      return any;
    };
    const index = () => {
      const h = new Hash(c * 0.8);
      E.forEach(([a, b], i) => h.put(V[a], V[b], i));
      return h;
    };
    const split = () => {
      let any = false;
      const h = index(),
        used = new Set(E.flat()),
        cutAt = new Map();
      for (const v of used) {
        const p = V[v],
          t = 0.24 * c;
        for (const i of h.near([p[0] - t, p[1] - t], [p[0] + t, p[1] + t])) {
          const [a, b] = E[i];
          if (a == v || b == v || cutAt.has(i)) continue;
          const q = segDist(p, V[a], V[b]);
          if (q[0] < t && q[1] > 0.02 && q[1] < 0.98) {
            cutAt.set(i, v);
            any = true;
          }
        }
      }
      if (any) {
        const O = [];
        E.forEach((e, i) => {
          if (cutAt.has(i)) {
            const v = cutAt.get(i);
            O.push([e[0], v], [v, e[1]]);
            soft.add(v);
          } else O.push(e);
        });
        E = O;
      }
      return any;
    };
    const cross = () => {
      let any = false;
      const h = index(),
        done = new Set(),
        O = [];
      E.forEach((e, i) => {
        if (done.has(i)) return;
        for (const j of h.near(V[e[0]], V[e[1]])) {
          if (j <= i || done.has(j)) continue;
          const f = E[j];
          if (e.includes(f[0]) || e.includes(f[1])) continue;
          const z = hit(V[e[0]], V[e[1]], V[f[0]], V[f[1]]);
          if (!z) continue;
          const x = V.length;
          V.push(lerp(V[e[0]], V[e[1]], z[0]));
          soft.add(x);
          O.push([e[0], x], [x, e[1]], [f[0], x], [x, f[1]]);
          done.add(i);
          done.add(j);
          any = true;
          return;
        }
      });
      if (any) E = [...E.filter((_, i) => !done.has(i)), ...O];
      return any;
    };
    weld(0.3 * c);
    for (let g = 0; g < 14; g++) {
      const a = cross(),
        b = split(),
        d = weld(0.3 * c);
      if (!a && !b && !d) break;
    }
    for (let g = 0; g < 4; g++) {
      // slivers: pull their shortest side together
      const F = faces(V, E),
        f = F.list.filter(f => f.area > 0 && f.area < 0.13 * c * c && f.v.length > 2 && f.v.length < 7);
      if (!f.length) break;
      const touched = new Set();
      let any = false;
      for (const q of f) {
        let b = null,
          bd = Infinity;
        q.v.forEach((v, i) => {
          const w = q.v[(i + 1) % q.v.length],
            d = dist(V[v], V[w]);
          if (d < bd) {
            bd = d;
            b = [v, w];
          }
        });
        if (touched.has(b[0]) || touched.has(b[1])) continue;
        q.v.forEach(v => touched.add(v));
        const m = lerp(V[b[0]], V[b[1]], 0.5);
        V[b[0]] = m;
        V[b[1]] = m.slice();
        any = true;
      }
      if (!any) break;
      weld(0.02 * c);
      for (let z = 0; z < 6; z++) {
        const a = cross(),
          b2 = split(),
          d = weld(0.26 * c);
        if (!a && !b2 && !d) break;
      }
    }
    for (let g = 0; g < 16; g++) {
      // where ribbons overlap the mesh gets crowded: thin it until the cells are roomy again
      const L = E.filter(([a, b]) => (soft.has(a) || soft.has(b)) && dist(V[a], V[b]) < 0.56 * c).sort(
        (x, y) => dist(V[x[0]], V[x[1]]) - dist(V[y[0]], V[y[1]]),
      );
      if (!L.length) break;
      const touched = new Set(),
        nb = new Map();
      for (const [a, b] of E) {
        (nb.get(a) || nb.set(a, []).get(a)).push(b);
        (nb.get(b) || nb.set(b, []).get(b)).push(a);
      }
      let any = false;
      for (const [a, b] of L) {
        if (touched.has(a) || touched.has(b)) continue;
        const m = lerp(V[a], V[b], 0.5);
        for (const x of [a, b, ...nb.get(a), ...nb.get(b)]) touched.add(x);
        V[a] = m;
        V[b] = m.slice();
        soft.add(a);
        soft.add(b);
        any = true;
      }
      if (!any) break;
      weld(0.02 * c);
      for (let z = 0; z < 6; z++) {
        const a = cross(),
          b2 = split(),
          d = weld(0.26 * c);
        if (!a && !b2 && !d) break;
      }
    }
    const deg = new Map(),
      count = () => {
        deg.clear();
        for (const [a, b] of E) {
          deg.set(a, (deg.get(a) || 0) + 1);
          deg.set(b, (deg.get(b) || 0) + 1);
        }
      };
    count();
    for (let g = 0; g < 3; g++) {
      const n = E.length;
      E = E.filter(
        ([a, b]) =>
          !(
            (deg.get(a) == 1 || deg.get(b) == 1) &&
            deg.get(a) + deg.get(b) > 3 &&
            dist(V[a], V[b]) < 0.5 * c &&
            (soft.has(a) || soft.has(b))
          ),
      );
      if (E.length == n) break;
      count();
    }
    const bad = crossings(V, E);
    if (bad.length) {
      const kill = new Set();
      for (const [i, j] of bad)
        if (!kill.has(i) && !kill.has(j)) kill.add(dist(V[E[i][0]], V[E[i][1]]) > dist(V[E[j][0]], V[E[j][1]]) ? i : j);
      E = E.filter((_, i) => !kill.has(i));
    }
    if (soft.size) {
      // let the welded places settle
      const nb = new Map();
      for (const [a, b] of E) {
        (nb.get(a) || nb.set(a, []).get(a)).push(b);
        (nb.get(b) || nb.set(b, []).get(b)).push(a);
      }
      const U = V.map(p => p.slice());
      for (let g = 0; g < 6; g++)
        for (const i of soft) {
          const N = nb.get(i);
          if (!N || N.length < 3) continue;
          const m = [N.reduce((s, j) => s + V[j][0], 0) / N.length, N.reduce((s, j) => s + V[j][1], 0) / N.length],
            q = lerp(V[i], m, 0.3),
            d = dist(q, U[i]);
          V[i] = d > 0.22 * c ? lerp(U[i], q, (0.22 * c) / d) : q;
        }
      if (crossings(V, E).length) V = U;
    }
    net.V = V;
    net.E = E;
  }
  function crossings(V, E) {
    if (!E.length) return [];
    let s = 0;
    for (const [a, b] of E) s += dist(V[a], V[b]);
    const h = new Hash(max(4, s / E.length)),
      o = [];
    E.forEach(([a, b], i) => h.put(V[a], V[b], i));
    E.forEach((e, i) => {
      for (const j of h.near(V[e[0]], V[e[1]])) {
        if (j <= i) continue;
        const f = E[j];
        if (e.includes(f[0]) || e.includes(f[1])) continue;
        if (hit(V[e[0]], V[e[1]], V[f[0]], V[f[1]])) o.push([i, j]);
      }
    });
    return o;
  }
  function faces(V, E, aim) {
    // edges round each vertex by angle, then walk the faces (interior on the left)
    const R = new Map(),
      pos = new Map(),
      put = (v, e, end, g) => (R.get(v) || R.set(v, []).get(v)).push({ e, end, g });
    E.forEach(([a, b], i) => {
      const A = aim && aim(i, 0),
        B = aim && aim(i, 1);
      put(a, i, 0, A != null ? A : atan2(V[b][1] - V[a][1], V[b][0] - V[a][0]));
      put(b, i, 1, B != null ? B : atan2(V[a][1] - V[b][1], V[a][0] - V[b][0]));
    });
    for (const [v, l] of R) {
      l.sort((x, y) => x.g - y.g);
      l.forEach((x, k) => pos.set(x.e * 2 + x.end, [v, k]));
    }
    const seen = new Set(),
      list = [],
      side = [];
    E.forEach(() => side.push([null, null]));
    E.forEach((_, i) => {
      for (const s of [0, 1]) {
        let e = i,
          d = s;
        if (seen.has(e * 2 + d)) continue;
        const f = { v: [], h: [], area: 0 };
        do {
          seen.add(e * 2 + d);
          f.h.push([e, d]);
          f.v.push(E[e][d]);
          side[e][d] = f;
          const [w, k] = pos.get(e * 2 + 1 - d),
            l = R.get(w),
            n = l[(k - 1 + l.length) % l.length];
          e = n.e;
          d = n.end;
        } while (e != i || d != s);
        f.area = areaOf(f.v.map(v => V[v]));
        list.push(f);
      }
    });
    return { R, pos, list, side }; // side[e][0] = face left of a->b, side[e][1] = left of b->a
  }

  /* ---------- graph -> strands ---------- */
  function hobby(t, f) {
    const a = sqrt(2) * (sin(t) - sin(f) / 16) * (sin(f) - sin(t) / 16) * (cos(t) - cos(f)),
      r = (2 + a) / (3 * (1 + ((sqrt(5) - 1) / 2) * cos(t) + ((3 - sqrt(5)) / 2) * cos(f)));
    return clamp(r, 0.18, 0.95);
  }
  function arc(p, d, q, e) {
    const x = q[0] - p[0],
      y = q[1] - p[1],
      l = hypot(x, y);
    if (l < 1e-6) return [p, p, q, q];
    const g = atan2(y, x),
      t = turn(atan2(d[1], d[0]) - g + PI) - PI,
      f = turn(g - atan2(e[1], e[0]) + PI) - PI;
    return [p, add(p, d, l * hobby(t, f)), add(q, e, -l * hobby(f, t)), q];
  }
  function strandsOf(net, opt) {
    const c = net.c,
      V = net.V.map(p => p.slice()),
      E = net.E.map(([a, b]) => ({ a, b }));
    const hubV = new Set();
    for (const h of net.hubs || []) {
      hubV.add(h.hub);
      h.teeth.forEach((t, i) => E.push({ a: t.v, b: h.hub, m: t.m, T: t.T, ord: i }));
    }
    const EE = E.map(e => [e.a, e.b]),
      F = faces(V, EE, (i, end) => {
        const e = E[i];
        if (!e.m) return null;
        return end ? e.ord : atan2(e.m[1] - V[e.a][1], e.m[0] - V[e.a][0]);
      });
    for (const e of E) {
      if (!e.m) {
        e.m = lerp(V[e.a], V[e.b], 0.5);
        e.T = unit([V[e.b][0] - V[e.a][0], V[e.b][1] - V[e.a][1]]);
        e.l = dist(V[e.a], V[e.b]);
      } else e.l = c;
      e.N = left(e.T);
      e.s = 0;
    }
    for (const f of F.list) {
      const M = f.h.map(([e]) => E[e].m),
        hub = f.v.some(v => hubV.has(v));
      f.c = [M.reduce((s, p) => s + p[0], 0) / M.length, M.reduce((s, p) => s + p[1], 0) / M.length];
      f.big = hub ? f.h.length > 6 : f.area <= 0 || f.area > 3.4 * c * c || f.h.length < 3;
    }
    E.forEach((e, i) => {
      const [L, R] = F.side[i];
      e.inner = !L.big && !R.big;
      const a = L.big ? null : L.c,
        b = R.big ? null : R.c;
      let D =
        a && b
          ? [a[0] - b[0], a[1] - b[1]]
          : a
            ? [2 * (a[0] - e.m[0]), 2 * (a[1] - e.m[1])]
            : b
              ? [2 * (e.m[0] - b[0]), 2 * (e.m[1] - b[1])]
              : [e.N[0] * e.l * 0.86, e.N[1] * e.l * 0.86];
      let u = D[0] * e.T[0] + D[1] * e.T[1],
        v = max(0.1 * e.l, D[0] * e.N[0] + D[1] * e.N[1]);
      const q = clamp(v / e.l, 0.55, 1.8) * e.l;
      u = clamp((u * q) / v, -0.45 * min(q, e.l), 0.45 * min(q, e.l));
      e.D1 = unit([e.T[0] * (e.l - u) - e.N[0] * q, e.T[1] * (e.l - u) - e.N[1] * q]);
      e.D2 = unit([e.T[0] * (e.l + u) + e.N[0] * q, e.T[1] * (e.l + u) + e.N[1] * q]);
      e.f = [e.T[0] * u + e.N[0] * q, e.T[1] * u + e.N[1] * q];
    });
    gaps(E, F, opt, c);
    const port = (i, end, s) => {
      // where a strand sits on edge i when it comes from `end`, side s (0 left, 1 right), and which way it goes in
      const e = E[i],
        z = end ? -1 : 1;
      if (e.s == 0) return [e.m, s ? [e.D2[0] * z, e.D2[1] * z] : [e.D1[0] * z, e.D1[1] * z]];
      if (e.s == 1) {
        const k = (s == 0 ? 1 : -1) * z * 0.27 * min(c, e.l * 1.2);
        return [add(e.m, e.N, k), [e.T[0] * z, e.T[1] * z]];
      }
      const k = (s == 0 ? -1 : 1) * z;
      return [add(e.m, e.T, -z * 0.27 * e.l), [e.N[0] * k, e.N[1] * k]];
    };
    const exit = (i, end, s) => (E[i].s == 0 ? [1 - end, s] : E[i].s == 1 ? [1 - end, 1 - s] : [end, 1 - s]);
    const C = [],
      key = new Map(); // corners, each run counter-clockwise from edge x (its left side) to edge y (its right side)
    for (const [v, l] of F.R)
      l.forEach((x, k) => {
        const y = l[(k + 1) % l.length];
        let th = hubV.has(v) ? PI : turn(y.g - x.g);
        if (l.length == 1 || (th < 1e-9 && !hubV.has(v))) th = l.length == 1 ? TAU : th;
        key.set(x.e * 4 + x.end * 2, C.length);
        C.push({ v, x, y, th });
      });
    const cornerAt = (e, end, s) => {
      if (s == 0) return [key.get(e * 4 + end * 2), 1];
      const [v, k] = F.pos.get(e * 2 + end),
        l = F.R.get(v),
        x = l[(k - 1 + l.length) % l.length];
      return [key.get(x.e * 4 + x.end * 2), 0];
    };
    const pt0 = opt.point == null ? 0.5 : opt.point;
    const geo = C.map(q => {
      const [p, a] = port(q.x.e, q.x.end, 0),
        [r, b] = port(q.y.e, q.y.end, 1),
        d = [-a[0], -a[1]];
      if (hubV.has(q.v) || q.th < 3.95) return [arc(p, d, r, b)];
      const pt = pt0 * clamp((q.th - 4.05) / 0.5, 0, 1),
        g = q.x.g + q.th / 2,
        o = [cos(g), sin(g)],
        l = (E[q.x.e].l + E[q.y.e].l) / 2,
        h = l * (q.th < 5.4 ? 0.08 + 0.2 * pt : 0.13 + 0.24 * pt),
        z = add(V[q.v], o, h),
        t = left(o),
        k = pt * 1.15,
        i = unit([t[0] * (1 - pt * 0.55) + o[0] * k, t[1] * (1 - pt * 0.55) + o[1] * k]),
        j = unit([t[0] * (1 - pt * 0.55) - o[0] * k, t[1] * (1 - pt * 0.55) - o[1] * k]);
      return [arc(p, d, z, i), arc(z, j, r, b)];
    });
    const walk = () => {
      const seen = new Uint8Array(C.length),
        out = [];
      for (let s = 0; s < C.length; s++) {
        if (seen[s]) continue;
        const S = [];
        let k = s,
          f = 1;
        do {
          seen[k] = 1;
          const q = C[k],
            w = f ? q.y : q.x,
            sd = f ? 1 : 0,
            [en, es] = exit(w.e, w.end, sd);
          S.push({ k, f, e: w.e, over: E[w.e].s ? null : sd == 0 });
          [k, f] = cornerAt(w.e, en, es);
        } while (k != s || !f);
        out.push(S);
      }
      return out;
    };
    let W = walk();
    if (opt.single && W.length > 1) {
      mergeAll(E, W);
      for (const q of C) q.dirty = 1;
      geo.forEach((_, i) => {
        const q = C[i];
        if (E[q.x.e].s || E[q.y.e].s) {
          const [p, a] = port(q.x.e, q.x.end, 0),
            [r, b] = port(q.y.e, q.y.end, 1);
          if (geo[i].length == 1) geo[i] = [arc(p, [-a[0], -a[1]], r, b)];
          else {
            const z = geo[i][0][3],
              ti = unit([z[0] - geo[i][0][2][0], z[1] - geo[i][0][2][1]]),
              tj = unit([geo[i][1][1][0] - z[0], geo[i][1][1][1] - z[1]]);
            geo[i] = [arc(p, [-a[0], -a[1]], z, ti), arc(z, tj, r, b)];
          }
        }
      });
      W = walk();
    }
    const X = new Map(),
      crossingsOut = [];
    E.forEach((e, i) => {
      if (!e.s) {
        X.set(i, crossingsOut.length);
        crossingsOut.push({ p: e.m, e: i, sin: abs(e.D1[0] * e.D2[1] - e.D1[1] * e.D2[0]) });
      }
    });
    const flat = geo.map(g => {
      const P = [];
      for (const b of g) {
        const n = clamp(ceil((dist(b[0], b[1]) + dist(b[1], b[2]) + dist(b[2], b[3])) / (c * 0.075)), 4, 28);
        for (let i = P.length ? 1 : 0; i <= n; i++) P.push(at3(b, i / n));
      }
      return P;
    });
    const strands = W.map((S, si) => {
      const pts = [],
        passes = [],
        bz = [];
      for (const a of S) {
        const P = a.f ? flat[a.k] : flat[a.k].slice().reverse();
        for (let i = pts.length ? 1 : 0; i < P.length; i++) pts.push(P[i]);
        bz.push(
          ...(a.f
            ? geo[a.k]
            : geo[a.k]
                .slice()
                .reverse()
                .map(b => [b[3], b[2], b[1], b[0]])),
        );
        if (a.over != null) passes.push({ x: X.get(a.e), over: a.over, i: pts.length - 1, b: bz.length });
      }
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
      for (const p of passes) {
        p.s = cum[p.i];
        crossingsOut[p.x][p.over ? 'over' : 'under'] = { k: si, s: p.s };
      }
      return { pts, cum, len: cum[cum.length - 1], passes, bez: bz };
    });
    return {
      strands,
      crossings: crossingsOut,
      graph: {
        V,
        E: E.map((e, i) => ({
          a: e.a,
          b: e.b,
          m: e.m,
          s: e.s,
          T: e.T,
          l: e.l,
          f: e.f,
          inner: e.inner,
          hub: hubV.has(e.b),
        })),
      },
    };
  }
  function gaps(E, F, opt, c, reach = 0.3) {
    // crossings that were turned into gaps: by hand, or scattered with the drawing's own symmetry
    const h = new Hash(c * 0.4);
    E.forEach((e, i) => h.put(e.m, e.m, i));
    const near = (p, t) => {
      let b = -1,
        d = t;
      for (const i of h.near([p[0] - t, p[1] - t], [p[0] + t, p[1] + t])) {
        const q = dist(E[i].m, p);
        if (q < d) {
          d = q;
          b = i;
        }
      }
      return b;
    };
    if (opt.gaps > 0) {
      const I0 = E.map((e, i) => i).filter(i => E[i].inner && !E[i].s),
        sym = I0.length
          ? symmetry(
              E.map(e => e.m),
              near,
              c,
            )
          : null;
      const tries = [];
      for (let K = sym ? sym.k : 0; K >= 1; K--)
        if (!(sym.k % K) && !(K > 2 && I0.length / K < 8)) {
          tries.push([K, true]);
          if (K > 2) tries.push([K, false]);
        }
      for (const [K, mir] of tries) {
        // all of the drawing's symmetry if there is room for it, else a part of it
        const R = rng((opt.seed || 1) * 7919),
          I = I0.slice(),
          seen = new Set(),
          taken = new Set(),
          open = [];
        let refused = 0;
        for (let i = I.length - 1; i > 0; i--) {
          const j = floor(R() * (i + 1));
          [I[i], I[j]] = [I[j], I[i]];
        }
        for (const i of I) {
          if (seen.has(i)) continue;
          const G = [...new Set(sym.move(E[i].m, K, mir).map(p => near(p, 0.25 * c)))].filter(
            j => j >= 0 && E[j].inner && !E[j].s && !seen.has(j),
          );
          G.forEach(j => seen.add(j));
          const go = R() < opt.gaps,
            ty = R() < 0.5 ? 1 : 2;
          if (!go) continue;
          const S = new Set();
          let ok = true;
          for (const j of G)
            for (const v of ['v' + E[j].a, 'v' + E[j].b, ...F.side[j]]) {
              if (taken.has(v) || S.has(v)) ok = false;
              S.add(v);
            }
          if (!ok) {
            refused++;
            continue;
          }
          S.forEach(v => taken.add(v));
          for (const j of G) open.push([j, ty]);
        }
        if (open.length || !refused) {
          for (const [j, ty] of open) E[j].s = ty;
          break;
        }
      }
    }
    for (const w of opt.walls || []) {
      const i = near([w.x, w.y], reach * c);
      if (i >= 0 && !E[i].fix) E[i].s = w.s;
    }
  }
  function symmetry(M, near, c) {
    // the turns and mirrors that carry the crossings onto one another
    const n = M.length,
      o = [M.reduce((s, p) => s + p[0], 0) / n, M.reduce((s, p) => s + p[1], 0) / n],
      st = max(1, floor(n / 160)),
      fits = f => {
        let k = 0,
          t = 0,
          d = 0;
        for (let i = 0; i < n; i += st) {
          t++;
          const p = f(M[i]),
            j = near(p, 0.25 * c);
          if (j >= 0) {
            k++;
            d += dist(M[j], p);
          } else if (t - k > 4 + (n / st) * 0.03) return Infinity;
        }
        return k >= 0.97 * t ? d / k : Infinity;
      };
    const spin = a => {
        const x = cos(a),
          y = sin(a);
        return p => [o[0] + (p[0] - o[0]) * x - (p[1] - o[1]) * y, o[1] + (p[0] - o[0]) * y + (p[1] - o[1]) * x];
      },
      flip = a => {
        const x = cos(2 * a),
          y = sin(2 * a);
        return p => [o[0] + (p[0] - o[0]) * x + (p[1] - o[1]) * y, o[1] + (p[0] - o[0]) * y - (p[1] - o[1]) * x];
      };
    const err = [Infinity, 0];
    for (let i = 2; i < 25; i++) err.push(fits(spin(TAU / i)));
    const least = min(...err.slice(2));
    let k = 1;
    for (let i = 24; i > 1; i--)
      if (err[i] < Infinity && err[i] <= least + 0.03 * c) {
        k = i;
        break;
      }
    let mir = null;
    for (const a of [PI / 2, 0, PI / 2 + PI / (2 * k), PI / 4])
      if (fits(flip(a)) < Infinity) {
        mir = flip(a);
        break;
      }
    return {
      k,
      move: (p, K, both) => {
        const L = [];
        for (let i = 0; i < K; i++) {
          const q = spin((i * TAU) / K)(p);
          L.push(q);
          if (mir && both) L.push(mir(q));
        }
        return L;
      },
    };
  }
  function mergeAll(E, W, now) {
    if (now) W = now; // opening one crossing between two strands joins them; do it until one is left
    const lab = new Map();
    W.forEach((S, k) =>
      S.forEach(a => {
        if (a.over != null) (lab.get(a.e) || lab.set(a.e, []).get(a.e)).push(k);
      }),
    );
    const f = W.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      },
      done = E.filter(e => e.s).map(e => e.m);
    for (let g = 1; g < W.length; g++) {
      let b = -1,
        bs = -Infinity;
      for (const [i, l] of lab) {
        if (l.length < 2 || find(l[0]) == find(l[1])) continue;
        const e = E[i];
        let d = 400;
        for (const p of done) d = min(d, dist(p, e.m));
        const s = (e.inner ? 1000 : 0) + d;
        if (s > bs) {
          bs = s;
          b = i;
        }
      }
      if (b < 0) break;
      const l = lab.get(b);
      f[find(l[0])] = find(l[1]);
      E[b].s = E[b].inner ? (g % 2 ? 2 : 1) : 1;
      done.push(E[b].m);
      lab.delete(b);
    }
  }

  /* ---------- closed curves that are strands themselves: find where they cross, weave them by the two-colour rule ---------- */
  function crossRings(R, c) {
    // every place two pieces of string cross, once each -> passes [x, position along the ring]
    const H = new Hash(c * 0.4),
      S = [],
      first = [];
    R.forEach((P, k) => {
      first.push(S.length);
      P.forEach((p, a) => {
        const q = P[(a + 1) % P.length];
        H.put(p, q, S.length);
        S.push([k, a, p, q]);
      });
    });
    const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0,
      X = [],
      pass = R.map(() => []);
    S.forEach(([k, a, p, q], i) => {
      for (const j of H.near(p, q)) {
        if (j <= i) continue;
        const [l, b, u, v] = S[j],
          n = R[k].length;
        if (k == l && (b - a <= 1 || (a == 0 && b == n - 1))) continue;
        if (side(p, q, u) == side(p, q, v) || side(u, v, p) == side(u, v, q)) continue;
        const z = hit(p, q, u, v);
        if (!z) continue;
        pass[k].push([X.length, a + clamp(z[0], 1e-6, 1 - 1e-6)]);
        pass[l].push([X.length, b + clamp(z[1], 1e-6, 1 - 1e-6)]);
        X.push(lerp(p, q, z[0]));
      }
    });
    pass.forEach(l => l.sort((x, y) => x[1] - y[1]));
    return { X, pass };
  }
  function measured(P) {
    const L = [0];
    for (let i = 0; i < P.length; i++) L.push(L[i] + dist(P[i], P[(i + 1) % P.length]));
    return L;
  }
  function untangle(R, c) {
    // a shaky hand leaves tiny curls and grazing touches: take them out before weaving
    for (let g = 0; g < 40; g++) {
      const { X, pass } = crossRings(R, c),
        L = R.map(measured),
        at = (k, u) => {
          const a = floor(u);
          return L[k][a] + (u - a) * (L[k][a + 1] - L[k][a]);
        };
      let hitOne = false;
      for (let k = 0; k < R.length && !hitOne; k++) {
        const l = pass[k],
          W = L[k][R[k].length];
        for (let i = 0; i < l.length && l.length > 1; i++) {
          const p = l[i],
            q = l[(i + 1) % l.length];
          if (p[0] != q[0]) continue;
          const d = (((at(k, q[1]) - at(k, p[1])) % W) + W) % W;
          if (d < 0.9 * c && d < W * 0.5) {
            const a = floor(p[1]),
              b = floor(q[1]),
              P = R[k];
            R[k] =
              b >= a && q[1] > p[1]
                ? [...P.slice(0, a + 1), X[p[0]], ...P.slice(b + 1)]
                : [X[p[0]], ...P.slice(b + 1, a + 1)];
            hitOne = true;
            break;
          }
        }
      }
      if (!hitOne) return { X, pass };
    }
    return crossRings(R, c);
  }
  function pole(P) {
    // a roomy place inside an outline
    const st = max(1, P.length / 40),
      Q = Array.from({ length: min(40, P.length) }, (_, i) => P[floor(i * st)]);
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of Q) b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
    const val = p => (inside(Q, p) ? distTo(Q, p, true) : -1),
      mid = [Q.reduce((s, p) => s + p[0], 0) / Q.length, Q.reduce((s, p) => s + p[1], 0) / Q.length];
    let best = mid,
      bv = val(mid) * 1.15;
    let sx = (b[2] - b[0]) / 8,
      sy = (b[3] - b[1]) / 8;
    for (let i = 1; i < 8; i++)
      for (let j = 1; j < 8; j++) {
        const p = [b[0] + i * sx, b[1] + j * sy],
          v = val(p);
        if (v > bv) {
          bv = v;
          best = p;
        }
      }
    for (let g = 0; g < 4; g++) {
      sx /= 2;
      sy /= 2;
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const p = [best[0] + i * sx, best[1] + j * sy],
          v = val(p);
        if (v > bv) {
          bv = v;
          best = p;
        }
      }
    }
    return best;
  }
  function roundabout(P, i, H, m, far, c) {
    // closes a loose line outside the drawing, so that over and under can be told by the two-colour rule; what is added is cut off again afterwards
    const n = P.length,
      leave = (e, u) => {
        let best = null,
          bc = Infinity;
        for (let k = 0; k < 24; k++) {
          const a = (k * TAU) / 24,
            d = [cos(a), sin(a)],
            along = d[0] * u[0] + d[1] * u[1];
          if (along < -0.5) continue;
          let x = 0,
            q = add(e, d, 0.3 * c);
          const L = [q];
          for (let g = 0; g < 400 && dist(q, m) < far; g++) {
            const z = add(q, d, 0.6 * c);
            for (const [p, r] of H.near(q, z)) if (hit(q, z, p, r)) x++;
            L.push((q = z));
          }
          const cost = x - 0.4 * along;
          if (cost < bc) {
            bc = cost;
            best = L;
          }
        }
        return best;
      },
      back = j => P[clamp(j, 0, n - 1)];
    const A = leave(P[n - 1], unit([P[n - 1][0] - back(n - 3)[0], P[n - 1][1] - back(n - 3)[1]])),
      B = leave(P[0], unit([P[0][0] - back(2)[0], P[0][1] - back(2)[1]])),
      g = p => atan2(p[1] - m[1], p[0] - m[0]),
      r = far + (1 + i) * c,
      a = g(A[A.length - 1]),
      w = turn(g(B[B.length - 1]) - a + PI) - PI,
      k = max(2, ceil((abs(w) * r) / c));
    return [
      ...A,
      ...Array.from({ length: k + 1 }, (_, j) => [m[0] + r * cos(a + (w * j) / k), m[1] + r * sin(a + (w * j) / k)]),
      ...B.reverse(),
    ];
  }
  function loosen(k, away, c) {
    // take out what was only added to close a line: the strand is open there, and its crossings are gone
    const S = [],
      gone = new Set();
    k.strands.forEach(s => {
      const e = s.pts.length - 1,
        P = s.pts.slice(0, e),
        i0 = P.findIndex((p, i) => away.has(p) && !away.has(P[(i + 1) % e]));
      if (i0 < 0) {
        if (!P.some(p => away.has(p))) S.push(s);
        else s.passes.forEach(q => gone.add(q.x));
        return;
      }
      const at = new Map(s.passes.map(q => [q.i % e, q])),
        next = j => {
          for (let z = 1; z < e; z++) {
            const q = P[(j + z) % e];
            if (away.has(q)) return true;
            if (!at.has((j + z) % e)) return false;
          }
          return true;
        },
        prev = j => {
          for (let z = 1; z < e; z++) {
            const q = P[(j - z + e) % e];
            if (away.has(q)) return true;
            if (!at.has((j - z + e) % e)) return false;
          }
          return true;
        };
      let run = null;
      const done = () => {
        if (run && run.pts.length > 1) {
          const cum = [0];
          for (let i = 1; i < run.pts.length; i++) cum.push(cum[i - 1] + dist(run.pts[i], run.pts[i - 1]));
          const len = cum[cum.length - 1];
          if (len > 0.3 * c)
            S.push({
              ...s,
              pts: run.pts,
              cum,
              len,
              passes: run.ps.map(q => ({ ...q, s: cum[q.i] })),
              open: true,
              loose: true,
            });
          else run.ps.forEach(q => gone.add(q.x));
        }
        run = null;
      };
      for (let z = 1; z <= e; z++) {
        const j = (i0 + z) % e,
          p = P[j],
          q = at.get(j);
        if (away.has(p) || (q && next(j) && prev(j))) {
          if (q) gone.add(q.x);
          done();
          continue;
        }
        run = run || { pts: [], ps: [] };
        if (q) run.ps.push({ ...q, i: run.pts.length });
        run.pts.push(p);
      }
      done();
    });
    const id = new Map(),
      crossings = [];
    k.crossings.forEach((x, i) => {
      if (!gone.has(i)) {
        id.set(i, crossings.length);
        crossings.push({ p: x.p, e: x.e, sin: x.sin });
      }
    });
    const E = k.graph.E.filter((_, i) => !k.crossings.some((x, j) => x.e == i && gone.has(j))),
      where = new Map(E.map((q, i) => [q, i]));
    crossings.forEach(x => (x.e = where.get(k.graph.E[x.e])));
    const strands = S.map((s, i) => {
      const passes = s.passes.filter(q => id.has(q.x)).map(q => ({ ...q, x: id.get(q.x) }));
      if (s.open) {
        const { bz, at } = smooth(s.pts, new Set(passes.map(q => q.i)), c, true);
        s = { ...s, bez: bz };
        for (const q of passes) q.b = at.get(q.i);
      }
      for (const q of passes) crossings[q.x][q.over ? 'over' : 'under'] = { k: i, s: q.s };
      return { ...s, passes };
    });
    const V = k.graph.V.slice(),
      tie = (v, m) => {
        const l = dist(V[v], m);
        if (l < 2.5 * c) return v;
        V.push(lerp(m, V[v], (0.7 * c) / l));
        return V.length - 1;
      };
    return {
      ...k,
      strands,
      crossings,
      graph: { ...k.graph, V, E: E.map(e => ({ ...e, a: tie(e.a, e.m), b: tie(e.b, e.m) })) },
    }; // the open side has no middle to run to
  }
  function lace(R, c, doc, ghosts = [], drawn = Infinity, away = null) {
    // drawn: from which one on the rings are lines somebody drew; away: points that only close a loose line             // drawn: from which one on the rings are lines somebody drew
    const { X, pass } = untangle(R, c),
      odd = p => {
        let o = false;
        for (const P of R) if (inside(P, p)) o = !o;
        return o;
      };
    const rings = R.map((P, k) => {
      // the drawn points with the crossings put in between
      const pts = [],
        ix = [];
      let j = 0;
      const l = pass[k];
      P.forEach((p, a) => {
        pts.push(p);
        while (j < l.length && floor(l[j][1]) == a) {
          ix.push(pts.length);
          pts.push(X[l[j][0]]);
          j++;
        }
      });
      const L = measured(pts),
        n = l.length,
        W = L[pts.length],
        gap = i => (((L[ix[(i + 1) % n]] - L[ix[i]]) % W) + W) % W || W;
      const from = n
        ? l
            .map((_, i) => i)
            .sort((a, b) => gap(b) - gap(a))
            .slice(0, 5)
        : [0];
      let vote = 0;
      for (const i of from) {
        const s = n ? (L[ix[i]] + gap(i) / 2) % W : 0;
        let a = 0;
        while (a < pts.length - 1 && L[a + 1] <= s) a++;
        const p = pts[a],
          q = pts[(a + 1) % pts.length],
          d = unit([q[0] - p[0], q[1] - p[1]]),
          o = odd(add(lerp(p, q, 0.5), left(d), min(0.04 * c, 0.5)));
        vote += o == !!(i % 2) ? 1 : -1;
      } // is this side inside an odd number of rings before pass 0?
      return { pts, ix, L, x: l.map(q => q[0]), odd0: vote > 0 };
    });
    /* arcs between neighbouring crossings; dart 2a runs forwards along arc a, 2a+1 backwards */
    const arcs = [],
      darts = X.map(() => []);
    rings.forEach((r, k) =>
      r.x.forEach((x, i) => {
        const n = r.x.length,
          y = r.x[(i + 1) % n],
          a = r.ix[i],
          b = r.ix[(i + 1) % n],
          N = r.pts.length,
          P = [r.pts[a]];
        for (let j = (a + 1) % N; ; j = (j + 1) % N) {
          P.push(r.pts[j]);
          if (j == b) break;
        }
        const id = arcs.length;
        r.first = i ? r.first : id;
        arcs.push({ k, i, x, y, P, odd: r.odd0 == !!(i % 2) });
        const g = (p, q) => atan2(q[1] - p[1], q[0] - p[0]);
        darts[x].push({ d: 2 * id, g: g(P[0], P[1]) });
        darts[y].push({ d: 2 * id + 1, g: g(P[P.length - 1], P[P.length - 2]) });
      }),
    );
    const pos = [];
    darts.forEach((l, x) => {
      l.sort((a, b) => a.g - b.g);
      l.forEach((q, j) => (pos[q.d] = [x, j]));
    });
    const face = [],
      faces = [];
    for (let d0 = 0; d0 < 2 * arcs.length; d0++) {
      if (face[d0]) continue;
      const f = { P: [], odd: d0 % 2 ? !arcs[d0 >> 1].odd : arcs[d0 >> 1].odd, id: faces.length };
      let d = d0;
      do {
        face[d] = f;
        const Q = arcs[d >> 1].P;
        for (let i = 0; i < Q.length - 1; i++) f.P.push(d % 2 ? Q[Q.length - 1 - i] : Q[i]);
        const [x, j] = pos[d ^ 1];
        d = darts[x][(j + 3) % 4].d;
      } while (d != d0);
      f.area = areaOf(f.P);
      faces.push(f);
    }
    const up = R.map((_, i) => i),
      root = i => {
        while (up[i] != i) i = up[i] = up[up[i]];
        return i;
      };
    darts.forEach(l => {
      const k = l.map(q => arcs[q.d >> 1].k);
      k.forEach(j => (up[root(j)] = root(k[0])));
    });
    const outer = new Map();
    for (const a of [...Array(arcs.length * 2).keys()])
      if (face[a].area < 0) outer.set(root(arcs[a >> 1].k), face[a].odd);
    const V = [],
      node = f => {
        if (f.v == null) {
          f.v = V.length;
          V.push(f.area > 0 ? pole(f.P) : f.P[0]);
        }
        return f.v;
      };
    const E = X.map((m, x) => {
      const l = darts[x],
        base = outer.get(root(arcs[l[0].d >> 1].k)),
        j = face[l[0].d].odd != base ? 0 : 1,
        F = [0, 1, 2, 3].map(i => face[l[i].d]),
        a = node(F[j]),
        b = node(F[j + 2]),
        h = l[(j + 2) % 4].g,
        w = turn(l[(j + 3) % 4].g - h),
        t = h + w / 2;
      return {
        a,
        b,
        m,
        j,
        s: 0,
        T: [cos(t), sin(t)],
        l: dist(V[a], V[b]),
        inner: F.every(f => f.area > 0),
        F,
        sin: abs(sin(w)),
      };
    });
    /* some crossings are to be opened: cut there, join the ends the other way, and start again */
    const act = !doc ? [] : E;
    if (act.length) {
      if (away)
        rings.forEach(r =>
          r.x.forEach((x, i) => {
            const n = r.pts.length;
            if (away.has(r.pts[(r.ix[i] + 1) % n]) || away.has(r.pts[(r.ix[i] - 1 + n) % n])) {
              E[x].fix = true;
              E[x].inner = false;
            }
          }),
        );
      gaps(
        E,
        { side: E.map(e => [e.F[1 - e.j], e.F[3 - e.j]]) },
        { ...doc, walls: (doc.walls || []).filter(w => !(doc.used && doc.used.has(w))) },
        c,
        0.16,
      );
      if (doc.single && R.length > 1)
        mergeAll(
          E,
          rings.map(r => r.x.map(x => ({ over: E[x].s ? null : true, e: x }))),
          arcs.some(a => E[a.x].s) ? relabel(E, arcs, pos) : null,
        );
      if (E.some(e => e.s))
        return lace(
          reroute(R, arcs, darts, pos, E, c),
          c,
          null,
          [...ghosts, ...E.filter(e => e.s).map(e => ({ m: e.m, s: e.s, T: e.T, l: c }))],
          Infinity,
          away,
        );
    }
    let lone = 0;
    rings.forEach(r => {
      if (!r.x.length) {
        V.push(pole(r.pts));
        lone++;
      }
    });
    const out = X.map((p, x) => ({ p, e: x, sin: max(0.05, E[x].sin) }));
    const strands = rings.map((r, k) => {
      const pts = [...r.pts, r.pts[0]],
        { bz, at } = smooth(r.pts, new Set(r.ix), c),
        passes = r.x.map((x, i) => {
          const over = r.odd0 == !!(i % 2),
            p = { x, over, i: r.ix[i], b: at.get(r.ix[i]), s: r.L[r.ix[i]] };
          out[x][over ? 'over' : 'under'] = { k, s: p.s };
          return p;
        });
      return { pts, cum: r.L, len: r.L[r.pts.length], passes, bez: bz, ...(k >= drawn ? { stiff: true } : {}) };
    });
    const all = {
      strands,
      crossings: out,
      graph: {
        V,
        lone,
        E: [
          ...E.map(e => ({ a: e.a, b: e.b, m: e.m, s: 0, T: e.T, l: e.l, inner: e.inner, hub: false })),
          ...ghosts.map(g => ({ a: 0, b: 0, m: g.m, s: g.s, T: g.T, l: g.l, inner: true, hub: false, ghost: true })),
        ],
      },
    };
    return away ? loosen(all, away, c) : all;
  }
  const partner = (j, j0, s) => {
    const q = (j - j0 + 4) % 4;
    return (j0 + (s == 1 ? [3, 2, 1, 0] : [1, 0, 3, 2])[q]) % 4;
  }; // which arm a strand leaves by when a crossing is opened: 1 joins the two dark corners, 2 parts them
  function relabel(E, arcs, pos) {
    // which strand each arc belongs to once the opened crossings are followed
    const lab = new Array(arcs.length),
      byDart = new Map();
    pos.forEach(([x, j], d) => byDart.set(x * 4 + j, d));
    let n = 0;
    for (let a = 0; a < arcs.length; a++) {
      if (lab[a] != null) continue;
      let d = 2 * a;
      do {
        lab[d >> 1] = n;
        const [x, j] = pos[d ^ 1];
        d = byDart.get(x * 4 + (E[x].s ? partner(j, E[x].j, E[x].s) : (j + 2) % 4));
      } while (lab[d >> 1] == null);
      n++;
    }
    const o = Array.from({ length: n }, () => []);
    arcs.forEach((a, i) => {
      if (!E[a.x].s) o[lab[i]].push({ over: true, e: a.x });
    });
    return o;
  }
  function reroute(R, arcs, darts, pos, E, c) {
    const T = arcs.map(a => {
        // each arc, shortened where it meets an opened crossing
        const L = [0];
        for (let i = 1; i < a.P.length; i++) L.push(L[i - 1] + dist(a.P[i], a.P[i - 1]));
        const W = L[L.length - 1],
          h = min(0.65 * c, 0.47 * W),
          s0 = E[a.x].s ? h : 0,
          s1 = W - (E[a.y].s ? h : 0),
          Q = [],
          pt = s => {
            let i = 1;
            while (i < L.length - 1 && L[i] < s) i++;
            return lerp(a.P[i - 1], a.P[i], (s - L[i - 1]) / (L[i] - L[i - 1] || 1));
          };
        Q.push(pt(s0));
        a.P.forEach((p, i) => {
          if (L[i] > s0 + 1e-3 && L[i] < s1 - 1e-3) Q.push(p);
        });
        Q.push(pt(s1));
        return Q;
      }),
      out = R.filter((_, k) => !arcs.some(a => a.k == k)),
      seen = new Set(),
      run = d => (d % 2 ? T[d >> 1].slice().reverse() : T[d >> 1]);
    for (let a = 0; a < arcs.length; a++) {
      if (seen.has(a)) continue;
      const P = [];
      let d = 2 * a;
      do {
        seen.add(d >> 1);
        const Q = run(d);
        P.push(...Q.slice(E[pos[d][0]].s ? 0 : 1, -1)); // leave the crossing point itself out, or the next look would see two strings touching there
        const [x, j] = pos[d ^ 1],
          n = darts[x][E[x].s ? partner(j, E[x].j, E[x].s) : (j + 2) % 4].d;
        if (E[x].s) {
          const N = run(n),
            z = Q[Q.length - 1],
            y = Q[Q.length - 2],
            b = arc(z, unit([z[0] - y[0], z[1] - y[1]]), N[0], unit([N[1][0] - N[0][0], N[1][1] - N[0][1]]));
          P.push(z);
          for (let i = 1; i < 12; i++) P.push(at3(b, i / 12));
        }
        d = n;
      } while (!seen.has(d >> 1));
      out.push(P);
    }
    return out;
  }
  function smooth(P, must, c, open) {
    // a dense outline as few cubics; `must` are points that have to be joints
    const n = P.length,
      far = (i, d) => {
        let j = i,
          l = 0;
        for (let g = 0; g < n; g++) {
          if (open && (j + d < 0 || j + d >= n)) break;
          const k = (j + d + n) % n;
          l += dist(P[j], P[k]);
          j = k;
          if (l > 0.012 * c) break;
        }
        return j;
      },
      A = [],
      B = []; // direction in, direction out
    for (let i = 0; i < n; i++) {
      const a = far(i, -1),
        b = far(i, 1);
      let u = unit([P[i][0] - P[a][0], P[i][1] - P[a][1]]),
        v = unit([P[b][0] - P[i][0], P[b][1] - P[i][1]]);
      if (a == i) u = v;
      if (b == i) v = u;
      const k = u[0] * v[0] + u[1] * v[1];
      if (k < 0.86) {
        A.push(u);
        B.push(v);
      } else {
        const p = dist(P[i], P[a]),
          q = dist(P[b], P[i]),
          t = unit([u[0] * q + v[0] * p, u[1] * q + v[1] * p]);
        A.push(t);
        B.push(t);
      }
    }
    const N = [0];
    let l = 0,
      w = 0;
    for (let i = 1; i < n; i++) {
      l += dist(P[i], P[i - 1]);
      const h = N[N.length - 1];
      w = B[h][0] * A[i][0] + B[h][1] * A[i][1];
      const corner = A[i] != B[i];
      if (must.has(i) || corner || l > 0.55 * c || w < 0.8) {
        N.push(i);
        l = 0;
      }
    }
    if (open && N[N.length - 1] != n - 1) N.push(n - 1);
    const at = new Map(),
      bz = [];
    N.forEach((i, k) => {
      at.set(i, k);
      if (open && k == N.length - 1) return;
      const j = N[(k + 1) % N.length];
      let L = 0;
      for (let a = i; a != j || (!L && N.length == 1); a = (a + 1) % n) {
        L += dist(P[a], P[(a + 1) % n]);
        if (N.length == 1 && (a + 1) % n == i) break;
      }
      bz.push([P[i], add(P[i], B[i], L / 3), add(P[j], A[j], -L / 3), P[j]]);
    });
    return { bz, at };
  }

  /* ---------- room: where bands come too close they are pushed apart, and what they cross goes along; everything else stays where it is ---------- */
  function ease(k, c, o = {}) {
    const S = k.strands,
      nx = k.crossings.length,
      R = 0.52 * c,
      KA = 0.62,
      near = 1.75 * R,
      arcs = [];
    if (!S.length) return k;
    let N = nx;
    S.forEach((s, si) => {
      const P = s.passes.slice().sort((a, b) => a.s - b.s),
        n = P.length,
        span = (a, b, s0, len) => {
          const m = max(a < 0 && b < 0 ? 8 : 2, round(len / (0.19 * c)));
          arcs.push({ k: si, a, b, s0, len, m, loop: !n && !s.open, at: N });
          N += a < 0 && b < 0 ? m + (s.open ? 1 : 0) : m - 1 + (a < 0) + (b < 0);
        };
      if (!n) return span(-1, -1, 0, s.len);
      if (s.open) {
        if (P[0].s > 1e-6) span(-1, P[0].x, 0, P[0].s);
        for (let i = 1; i < n; i++) span(P[i - 1].x, P[i].x, P[i - 1].s, P[i].s - P[i - 1].s);
        if (s.len - P[n - 1].s > 1e-6) span(P[n - 1].x, -1, P[n - 1].s, s.len - P[n - 1].s);
      } else
        P.forEach((p, i) => {
          const q = P[(i + 1) % n],
            l = (((q.s - p.s) % s.len) + s.len) % s.len;
          span(p.x, q.x, p.s, l < 1e-6 ? s.len : l);
        });
    });
    if (N > 60000) return k;
    const X0 = new Float64Array(N),
      Y0 = new Float64Array(N),
      U = new Float64Array(N),
      W = new Float64Array(N),
      arc = new Int32Array(N).fill(-1),
      D1 = new Float64Array(N),
      D2 = new Float64Array(N),
      nb = new Int32Array(4 * N).fill(-1),
      nn = new Uint8Array(N),
      slow = new Float64Array(N).fill(1),
      join = (a, b) => {
        if (nn[a] < 4 && nn[b] < 4) {
          nb[4 * a + nn[a]++] = b;
          nb[4 * b + nn[b]++] = a;
        }
      };
    k.crossings.forEach((x, i) => {
      X0[i] = x.p[0];
      Y0[i] = x.p[1];
      if (x.over && x.under && S[x.over.k].stiff | S[x.under.k].stiff) slow[i] = 0.3;
    });
    const spot = (s, z) => {
      const C = s.cum,
        L = s.len;
      if (z > L) z -= L;
      let a = 0,
        b = C.length - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        C[m] <= z ? (a = m) : (b = m);
      }
      const t = (z - C[a]) / (C[a + 1] - C[a] || 1),
        p = s.pts[a],
        q = s.pts[a + 1];
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    };
    arcs.forEach((a, id) => {
      const I = (a.I = []);
      let at = a.at;
      for (let j = 0; j <= a.m; j++) {
        if (j == 0 && a.a >= 0) {
          I.push(a.a);
          continue;
        }
        if (j == a.m && a.b >= 0) {
          I.push(a.b);
          continue;
        }
        if (j == a.m && a.loop) break;
        const p = spot(S[a.k], a.s0 + (a.len * j) / a.m);
        X0[at] = p[0];
        Y0[at] = p[1];
        arc[at] = id;
        if (S[a.k].stiff) slow[at] = 0.3;
        D1[at] = (a.len * j) / a.m;
        D2[at] = a.len - D1[at];
        I.push(at++);
      }
      for (let j = 1; j < I.length; j++) join(I[j - 1], I[j]);
      if (a.loop) join(I[I.length - 1], I[0]);
    });
    const AA = Int32Array.from(arcs, a => a.a),
      AB = Int32Array.from(arcs, a => a.b),
      want = (i, j) => {
        // how far apart have two points to be? near a crossing they share as little as a good angle asks for, on one bend nothing
        const a = arc[i],
          b = arc[j];
        if (a < 0 && b < 0) return R;
        if (a == b) {
          let e = abs(D1[i] - D1[j]);
          if (arcs[a].loop) e = min(e, arcs[a].len - e);
          if (e < near) return 0;
          return AA[a] >= 0 && AA[a] == AB[a] ? min(R, KA * hypot(D1[i], D2[j]), KA * hypot(D2[i], D1[j])) : R;
        }
        let q = R;
        const ia = a < 0 ? i : AA[a],
          ib = a < 0 ? -2 : AB[a],
          ja = b < 0 ? j : AA[b],
          jb = b < 0 ? -3 : AB[b],
          i1 = a < 0 ? 0 : D1[i],
          i2 = D2[i],
          j1 = b < 0 ? 0 : D1[j],
          j2 = D2[j];
        if (ia >= 0) {
          if (ia == ja) q = min(q, KA * hypot(i1, j1));
          if (ia == jb) q = min(q, KA * hypot(i1, j2));
        }
        if (ib >= 0) {
          if (ib == ja) q = min(q, KA * hypot(i2, j1));
          if (ib == jb) q = min(q, KA * hypot(i2, j2));
        }
        return q;
      };
    let bx = Infinity,
      by = Infinity,
      cx = -Infinity,
      cy = -Infinity;
    for (let i = 0; i < N; i++) {
      if (X0[i] < bx) bx = X0[i];
      if (X0[i] > cx) cx = X0[i];
      if (Y0[i] < by) by = Y0[i];
      if (Y0[i] > cy) cy = Y0[i];
    }
    const g = 1.25 * R;
    bx -= c;
    by -= c;
    const gx = ceil((cx - bx + c) / g) + 1,
      gy = ceil((cy - by + c) / g) + 1;
    if (!(gx * gy < 4e6)) return k;
    const from = new Int32Array(gx * gy + 1),
      item = new Int32Array(N),
      cell = new Int32Array(N);
    let PI_ = new Int32Array(4096),
      PJ = new Int32Array(4096),
      PW = new Float64Array(4096),
      pn = 0;
    const hot = new Uint8Array(N);
    const loopy = Uint8Array.from(arcs, a => (a.loop ? 1 : 0)),
      act = [],
      scan = all => {
        const lim = all ? R * R * 0.865 : g * g;
        from.fill(0);
        for (let i = 0; i < N; i++) {
          cell[i] = floor((Y0[i] + W[i] - by) / g) * gx + floor((X0[i] + U[i] - bx) / g);
          from[cell[i] + 1]++;
        }
        for (let i = 0; i < gx * gy; i++) from[i + 1] += from[i];
        const fill = from.slice();
        for (let i = 0; i < N; i++) item[fill[cell[i]]++] = i;
        pn = 0;
        for (let o = 0, e = all ? N : act.length; o < e; o++) {
          const i = all ? o : act[o],
            x = X0[i] + U[i],
            y = Y0[i] + W[i];
          for (let dy = -gx; dy <= gx; dy += gx) {
            const q = cell[i] + dy,
              lo = max(0, q - 1),
              hi = min(gx * gy, q + 2);
            if (hi <= lo) continue;
            for (let t = from[lo], e = from[hi]; t < e; t++) {
              const j = item[t];
              if (j <= i && (all || j == i || hot[j])) continue;
              const u = x - X0[j] - U[j],
                v = y - Y0[j] - W[j],
                d2 = u * u + v * v;
              if (d2 >= lim) continue;
              const a = arc[i];
              if (a >= 0 && a == arc[j] && !loopy[a] && abs(D1[i] - D1[j]) < near) continue;
              const w = want(i, j);
              if (!w) continue;
              if (all && d2 >= w * w * 0.865) continue;
              if (pn == PI_.length) {
                const big = A => {
                  const B = new A.constructor(2 * A.length);
                  B.set(A);
                  return B;
                };
                PI_ = big(PI_);
                PJ = big(PJ);
                PW = big(PW);
              }
              PI_[pn] = i;
              PJ[pn] = j;
              PW[pn++] = w;
            }
          }
        }
      };
    scan(true);
    if (!pn) return k;
    for (let q = 0; q < pn; q++)
      for (const i of [PI_[q], PJ[q]])
        if (!hot[i]) {
          hot[i] = 1;
          act.push(i);
        }
    for (let g = 0, a = 0; g < 18; g++) {
      const e = act.length;
      for (; a < e; a++)
        for (let z = 0; z < nn[act[a]]; z++) {
          const j = nb[4 * act[a] + z];
          if (!hot[j]) {
            hot[j] = 1;
            act.push(j);
          }
        }
    } // only the neighbourhood of a narrow place gives way
    const F = new Float64Array(N),
      G = new Float64Array(N),
      M = new Uint16Array(N),
      n = act.length,
      T = o.steps || 70,
      cap = 0.55 * c,
      most = 0.12 * c,
      stay = o.stay,
      was = new Uint8Array(N),
      U1 = new Float64Array(N),
      W1 = new Float64Array(N);
    let gone = Infinity; // gone: how far any point has come since the pairs were last looked up
    for (let t = 0; t < T; t++) {
      if (gone > 0.015 * R * R) {
        scan(false);
        U1.set(U);
        W1.set(W);
      }
      gone = 0;
      let worst = 0;
      for (const i of act) {
        F[i] = G[i] = M[i] = 0;
      }
      for (let q = 0; q < pn; q++) {
        const i = PI_[q],
          j = PJ[q],
          w = PW[q];
        let u = X0[i] + U[i] - X0[j] - U[j],
          v = Y0[i] + W[i] - Y0[j] - W[j],
          d = sqrt(u * u + v * v);
        if (d >= w) continue;
        if (d < 1e-6) {
          u = 1e-3;
          v = 1e-3;
          d = 1.5e-3;
        }
        const f = ((w - d) / d) * 0.5;
        if (w - d > worst) worst = w - d;
        F[i] += u * f;
        G[i] += v * f;
        M[i]++;
        F[j] -= u * f;
        G[j] -= v * f;
        M[j]++;
      }
      if (worst < 0.05 * R) break;
      for (let a = 0; a < n; a++) {
        const i = act[a];
        if (!M[i]) continue;
        const f = slow[i] / sqrt(M[i]);
        let u = F[i] * f,
          v = G[i] * f;
        const m = sqrt(u * u + v * v);
        if (m > most) {
          u *= most / m;
          v *= most / m;
        }
        U[i] += u;
        W[i] += v;
      }
      for (let r = 0; r < 2; r++)
        for (let a = 0; a < n; a++) {
          const i = act[a],
            m = nn[i];
          if (!m) continue;
          let u = 0,
            v = 0;
          for (let z = 0; z < m; z++) {
            const j = nb[4 * i + z];
            u += U[j];
            v += W[j];
          }
          F[i] = U[i] + 0.55 * (u / m - U[i]);
          G[i] = W[i] + 0.55 * (v / m - W[i]);
          if (a == n - 1)
            for (const j of act)
              if (nn[j]) {
                U[j] = F[j];
                W[j] = G[j];
              }
        }
      for (let a = 0; a < n; a++) {
        const i = act[a];
        const keep = slow[i] < 1 ? 0.93 : 0.992;
        U[i] *= keep;
        W[i] *= keep;
        const m = sqrt(U[i] * U[i] + W[i] * W[i]);
        if (m > cap) {
          U[i] *= cap / m;
          W[i] *= cap / m;
        }
        if (stay && t % 8 == 7 && m > 0.04 * c && was[i] < 2) {
          if (!was[i]) was[i] = stay([X0[i], Y0[i]]) ? 1 : 2;
          if (was[i] == 1 && !stay([X0[i] + U[i], Y0[i] + W[i]])) {
            U[i] *= 0.4;
            W[i] *= 0.4;
          }
        }
        const u = U[i] - U1[i],
          v = W[i] - W1[i];
        if (u * u + v * v > gone) gone = u * u + v * v;
      }
    }
    let tight = R;
    for (let q = 0; q < pn; q++)
      if (PW[q] > 0.98 * R) {
        const i = PI_[q],
          j = PJ[q],
          d = hypot(X0[i] + U[i] - X0[j] - U[j], Y0[i] + W[i] - Y0[j] - W[j]);
        if (d < tight) tight = d;
      } // how close two bands still are where it is narrowest
    /* the strands go along: every point by as much as its place between two crossings has moved */
    const mine = S.map(() => []);
    arcs.forEach(a => mine[a.k].push(a));
    const strands = S.map((s, si) => {
      const L = mine[si];
      if (!L.some(a => a.I.some(i => hot[i]))) return s;
      const Z = [],
        I = [];
      for (const a of L)
        a.I.forEach((i, j) => {
          if (j == a.m && a !== L[L.length - 1] && !a.loop) return;
          Z.push(a.s0 + (a.len * j) / a.m);
          I.push(i);
        });
      if (L[0].loop) {
        Z.push(s.len);
        I.push(I[0]);
      }
      const z0 = Z[0],
        last = Z.length - 1;
      const off = z => {
          if (z < z0 - 1e-9) z += s.len;
          let a = 0,
            b = last;
          while (b - a > 1) {
            const m = (a + b) >> 1;
            Z[m] <= z ? (a = m) : (b = m);
          }
          const t = clamp((z - Z[a]) / (Z[b] - Z[a] || 1), 0, 1),
            i = I[a],
            j = I[b];
          return [U[i] + (U[j] - U[i]) * t, W[i] + (W[j] - W[i]) * t];
        },
        e = s.pts.length - 1,
        pts = s.pts.map((p, i) => {
          const u = off(!s.open && i == e ? 0 : s.cum[i]);
          return [p[0] + u[0], p[1] + u[1]];
        }),
        cum = [0];
      for (let i = 1; i <= e; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
      const { bz, at } = smooth(
        pts.slice(0, s.open ? e + 1 : e),
        new Set(s.passes.map(p => (s.open ? p.i : p.i % e))),
        c,
        s.open,
      );
      return {
        ...s,
        pts,
        cum,
        len: cum[e],
        bez: bz,
        passes: s.passes.map(p => ({
          ...p,
          s: cum[p.i],
          b: at.get(s.open ? p.i : p.i % e) || (s.open ? 0 : bz.length),
        })),
      };
    });
    const crossings = k.crossings.map((x, i) =>
        hot[i] ? { ...x, p: [X0[i] + U[i], Y0[i] + W[i]], w: x.w || x.p } : x,
      ),
      ways = crossings.map(() => []);
    strands.forEach((s, si) => {
      const e = s.pts.length - 1;
      s.passes.forEach(p => {
        crossings[p.x] = { ...crossings[p.x], [p.over ? 'over' : 'under']: { k: si, s: p.s } };
        const a = s.pts[s.open ? max(0, p.i - 2) : (p.i - 2 + e) % e],
          b = s.pts[s.open ? min(e, p.i + 2) : (p.i + 2) % e];
        ways[p.x].push(unit([b[0] - a[0], b[1] - a[1]]));
      });
    });
    ways.forEach(([a, b], i) => {
      if (hot[i] && b) crossings[i].sin = max(0.05, abs(a[0] * b[1] - a[1] * b[0]));
    });
    const E = k.graph.E.slice();
    crossings.forEach((x, i) => {
      if (hot[i] && E[x.e]) E[x.e] = { ...E[x.e], m: x.p, w: E[x.e].w || E[x.e].m };
    });
    return { ...k, strands, crossings, tight, graph: { ...k.graph, E } }; // w: the place by which a crossing opened by hand is remembered
  }

  /* ---------- numbers first: drawings that come straight from an equation ---------- */
  function panel(p, q, c = 40, x = 0, y = 0, n = 0) {
    // p rows and q columns of dots, every neighbour joined; n > 0 keeps only a frame n dots wide
    const E = [],
      pts = [],
      id = new Map(),
      cut = n > 0 && 2 * n < min(p, q);
    for (let k = 0; k < p * q; k++) {
      const i = k % q,
        j = floor(k / q);
      if (cut && i >= n && i < q - n && j >= n && j < p - n) continue;
      id.set(k, pts.length);
      pts.push([x + (i - (q - 1) / 2) * c, y + (j - (p - 1) / 2) * c]);
    }
    for (const [k, a] of id) {
      if (k % q < q - 1 && id.has(k + 1)) E.push([a, id.get(k + 1)]);
      if (id.has(k + q)) E.push([a, id.get(k + q)]);
    }
    return { mode: 'graph', closed: true, E, pts };
  }
  function table(p, q, n = 0) {
    // every path of a ball sent at 45 degrees over a q by p table, with a block in the middle when n > 0
    const cut = n > 0 && 2 * n < min(p, q),
      seen = new Set(),
      out = [],
      turn = (x, y, a, b) => [
        (a < 0 ? x == 0 : x == q) || (cut && y > n && y < p - n && x == (a > 0 ? n : q - n)) ? -a : a,
        (b < 0 ? y == 0 : y == p) || (cut && x > n && x < q - n && y == (b > 0 ? n : p - n)) ? -b : b,
      ];
    const go = (x, y, a, b) => {
      if (seen.has(x + ',' + y)) return;
      const P = [],
        s = [x, y, a, b].join();
      do {
        seen.add(x + ',' + y);
        P.push([x, y]);
        let t;
        do {
          x += a / 2;
          y += b / 2;
          t = turn(x, y, a, b);
        } while (t[0] == a && t[1] == b);
        [a, b] = t;
      } while ([x, y, a, b].join() != s);
      out.push(P);
    };
    for (let j = 0; j < p; j++) {
      go(0, j + 0.5, 1, 1);
      go(q, j + 0.5, -1, 1);
    }
    for (let i = 0; i < q; i++) {
      go(i + 0.5, 0, 1, 1);
      go(i + 0.5, p, 1, -1);
    }
    return out;
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const wave = (u, k) => (k > 0 ? Math.asin(clamp(k * cos(u), -1, 1)) / Math.asin(min(k, 1)) : cos(u)); // k = 0 is a cosine, k = 1 the zigzag of a billiard ball
  function stops(k) {
    return k > 0.6
      ? [0, 0.07, 0.17, 0.35, 0.7, PI / 2, PI - 0.7, PI - 0.35, PI - 0.17, PI - 0.07]
      : [0, 0.3, 0.6, 0.95, 1.3, PI - 1.3, PI - 0.95, PI - 0.6, PI - 0.3];
  }
  const beats = (f, k) => {
    const S = stops(k),
      o = [];
    for (let i = 0; i < 2 * f; i++) for (const s of S) o.push((i * PI + s) / f);
    return o;
  }; // the moments that matter for a wave that swings f times a round
  const swell = n => (n < 4 ? 0 : min(0.88, 0.5 + 0.13 * (n - 4))); // more layers need a wave nearer the zigzag, or the outer ones crowd together
  function ring(n, L, out = 280, k = swell(n)) {
    // r = R e^(a wave(L t / n)), n times round; out is the outer radius
    const g = gcd(n, L),
      m = n / g,
      a = min(0.8, (0.75 * n) / L),
      T = beats(L / g, k),
      S = [];
    T.forEach((t, i) => {
      const d = (i + 1 < T.length ? T[i + 1] : TAU + T[0]) - t,
        q = max(1, ceil((d * m) / 0.3));
      for (let z = 0; z < q; z++) S.push(t + (d * z) / q);
    });
    return Array.from({ length: g }, (_, j) => ({
      mode: 'line',
      n: 1,
      closed: true,
      pts: S.map(t => {
        const h = t * m - PI / 2 + (j * TAU) / L,
          r = out * Math.exp(a * (wave((L / g) * t, k) - 1));
        return [r * cos(h), r * sin(h)];
      }),
    }));
  }
  const ringCell = (n, L, out = 280, k = swell(n)) => {
    const a = min(0.8, (0.75 * n) / L);
    return clamp(2.6 * out * Math.exp(-a) * a * (1 - wave(PI / n, k)), 12, 46);
  }; // a ribbon size that fits between the layers
  function liss(a, b, X = 300, Y = 220, k = 0) {
    // x = X wave(a t + shift), y = Y wave(b t)
    const g = gcd(a, b),
      A = a / g,
      B = b / g;
    return Array.from({ length: g }, (_, j) => {
      const h = (PI * (2 * j + 1)) / (2 * b),
        T = [...beats(A, k).map(t => t - h / A), ...beats(B, k)]
          .map(t => ((t % TAU) + TAU) % TAU)
          .sort((x, y) => x - y)
          .filter((t, i, l) => !i || t - l[i - 1] > 0.012 / max(A, B));
      return { mode: 'line', n: 1, closed: true, pts: T.map(t => [X * wave(A * t + h, k), Y * wave(B * t, k)]) };
    });
  }
  function matrix(g) {
    // the graph's Laplacian modulo 2: opened crossings either drop their edge or melt its two ends into one
    const f = g.V.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      },
      E = g.E.filter(e => !e.ghost),
      id = new Map();
    let loops = 0;
    for (const e of E)
      if (e.s == 1) {
        const a = find(e.a),
          b = find(e.b);
        if (a == b) loops++;
        else f[a] = b;
      } // melting round a full circle cuts the drawing in two, one inside the other
    for (const e of E) for (const v of [e.a, e.b]) if (!id.has(find(v))) id.set(find(v), id.size);
    const n = id.size,
      w = ceil(n / 31) || 1,
      M = Array.from({ length: n }, () => new Int32Array(w)),
      flip = (i, j) => {
        M[i][(j / 31) | 0] ^= 1 << (j % 31);
      };
    for (const e of E) {
      if (e.s) continue;
      const a = id.get(find(e.a)),
        b = id.get(find(e.b));
      if (a == b) continue;
      flip(a, a);
      flip(b, b);
      flip(a, b);
      flip(b, a);
    }
    return { M, n, loops, of: v => id.get(find(v)) };
  }
  function rank2(M, n) {
    M = M.map(r => r.slice());
    let r = 0;
    for (let j = 0; j < n && r < M.length; j++) {
      const w = (j / 31) | 0,
        b = 1 << (j % 31);
      let p = r;
      while (p < M.length && !(M[p][w] & b)) p++;
      if (p == M.length) continue;
      [M[p], M[r]] = [M[r], M[p]];
      for (let i = 0; i < M.length; i++)
        if (i != r && M[i][w] & b) for (let k = 0; k < M[i].length; k++) M[i][k] ^= M[r][k];
      r++;
    }
    return r;
  }
  const count = g => {
    const { M, n, loops } = matrix(g);
    return n - rank2(M, n) + loops + (g.lone || 0);
  }; // strands without tracing a single one

  /* ---------- all together ---------- */
  function kinship(r, A, c) {
    // a piece of ground made of copies of the same shapes is filled like the first piece made that way -> its name, and the way from there to here
    const O = r.ids.map(i => A[i].o),
      n = O[0].sym || 1;
    if (r.part != null || O.some(o => o.turn0 == null || (o.sym || 1) != n)) return null;
    const el = o => o.el || [0, 0],
      name = q => {
        const [k, m] = el(q);
        return O.map(o => {
          const [i, j] = el(o),
            d = m ? k - i : i - k;
          return [sig({ o: o.base || o }), ((d % n) + n) % n, m ^ j, o.turn0].join(':');
        })
          .sort()
          .join(' ');
      };
    let best = null;
    for (const q of O) {
      const s = name(q);
      if (!best || s < best.s) best = { s, q };
    }
    return { key: 'own ' + c + ' ' + n + ' ' + best.s, o: best.q };
  }
  function lay(net, r, pat, c, rot, own) {
    // fill a piece of ground, or lay down again what was worked out for it before
    const o = own && own.o,
      f = o && o.f,
      back =
        f &&
        ((g, l) => {
          const P = l.P.slice(0, -1).map(g),
            q = new Curve(o.flip ? P.reverse() : P, true);
          q.corners = o.flip ? l.corners.map(s => q.W - s).reverse() : l.corners.slice();
          return q;
        });
    if (f) {
      const q = r;
      r = { ...q, has: p => q.has(f(p)), loops: q.loops.map(l => back(o.back, l)) };
    }
    const v0 = net.V.length,
      e0 = net.E.length,
      h = laid([o ? own.key : r.key, pat, o ? o.turn0 : rot].join('|'), () => {
        const n = new Net(c),
          mesh = (r.mesh = fillRegion(n, r, pat, c, o ? o.turn0 || 0 : rot));
        if (mesh && (pat != 'ring' || (!mesh.corner && rough(n, 0, 0) > 0.36))) even(n, 0, 0, r, c);
        return { V: n.V, E: n.E, mesh: r.mesh };
      });
    for (const p of h.V) net.v(f ? f(p).slice(0, 2) : [p[0], p[1]]);
    for (const [a, b] of h.E) net.E.push([a + v0, b + v0]);
    return (
      h.mesh && {
        ...h.mesh,
        loops: h.mesh.loops.map(l => {
          const q = l.map(i => i + v0);
          return f && o.flip ? q.reverse() : q;
        }),
      }
    );
  }
  function sown(o, c) {
    // the stages of the organic net, for a page that explains it
    const { A } = outlines([{ mode: 'area', ...o }], c);
    if (!A.length) return null;
    const reg = lands(A, [], c)[0],
      n = new Net(c),
      note = {};
    if (!reg.loops.length) return null;
    reg.mesh = pave(n, reg, c, 0.28 * c, note);
    if (!reg.mesh) return null;
    even(n, 0, 0, reg, c);
    const used = new Set(n.E.flat());
    return {
      ...note,
      pts: o.pts,
      V: [...used].map(i => n.V[i]),
      at: n.V,
      E: n.E,
      faces: facets(n, 0, 0, reg.has).F.length,
    };
  }
  function weave(doc) {
    const c = doc.cell || 40,
      net = new Net(c),
      ob = doc.objects || [],
      empty = { strands: [], crossings: [], graph: { V: [], E: [] } };
    const { A, H } = outlines(ob, c),
      thin = [];
    const regs = [];
    for (const r of lands(A, H, c).flatMap(r => (A[r.ids[0]].o.ghost ? [r] : apart(r, c)))) {
      const G = r.ids.map(i => A[i].o),
        o = G[0];
      if (o.ghost) {
        if (!o.soft && r.loops.length) {
          const edge = r.loops.map(l => new Zone(l.P, 0.75 * c, c));
          regs.push({ ...r, has: p => r.has(p) || edge.some(z => z.by(p)) });
        }
        continue;
      }
      r.mesh = lay(net, r, o.pat || 'sq', c, o.rot || 0, !r.cut && !H.length ? kinship(r, A, c) : null);
      if (r.mesh) regs.push(r);
      else if (!H.length && !r.cut && !r.part)
        thin.push(...G.filter(q => !q.cuts).map(q => ({ ...q, mode: 'line', closed: !q.r || !!q.closed, n: 2 })));
    } // a ghost is woven elsewhere and only keeps its ground
    let L = [...ob.filter(o => o.mode == 'line' && o.n != 1), ...thin];
    const V0 = net.V.slice(),
      E0 = net.E.slice(),
      P0 = net.par.slice();
    for (let g = 0; ; g++) {
      lineNet(net, L, c, doc.ratio || 1, doc.tip !== false, regs);
      const gone = new Set(g < 6 ? missing(net, L, c, regs) : []);
      if (!gone.size) break;
      L = L.map(o => (gone.has(o) ? { ...o, n: max(2, (o.n || 4) - 2), raw: (o.n || 4) < 4 } : o));
      net.V = V0.slice();
      net.E = E0.slice();
      net.par = P0.slice();
      net.hubs = null;
      net.less = true;
    } // too wide for the room it has: fewer strands
    const cords = ob
      .filter(o => o.mode == 'line' && o.n == 1)
      .map(o => {
        const loose = o.loose && !o.closed && !doc.single,
          k = curve({ ...o, closed: !loose }, c / 10);
        return k && k.W > c * 0.5 ? Object.assign(loose ? k.P : k.P.slice(0, -1), { loose }) : null;
      })
      .filter(Boolean);
    const own = net.E.length || net.hubs;
    for (const o of ob)
      if (o.mode == 'graph' && o.E) {
        const I = o.pts.map(p => net.v([p[0], p[1]]));
        for (const [a, b] of o.E) net.e(I[a], I[b]);
      }
    let k = empty;
    if (net.E.length || net.hubs) {
      if (own || crossings(net.V, net.E).length) planarize(net);
      if ((net.hubs || []).some(h => new Set(h.teeth.map(t => t.v)).size < h.teeth.length))
        return Object.assign(
          weave({ ...doc, objects: ob.map(o => (o.mode == 'line' && o.n > 2 && o.n % 2 ? { ...o, n: o.n - 1 } : o)) }),
          { less: true },
        ); // an odd ring squeezed out of shape: an even one fits
      if (net.E.length) k = strandsOf(net, cords.length ? { ...doc, single: false } : doc);
    }
    if (cords.length) {
      const jit = rng(9),
        e = c * 2e-4,
        shake = P => P.map(p => [p[0] + (jit() - 0.5) * e, p[1] + (jit() - 0.5) * e]),
        used = new Set(
          (doc.walls || []).filter(w => k.graph.E.some(q => q.s && hypot(q.m[0] - w.x, q.m[1] - w.y) < 0.3 * c)),
        );
      const R = [...k.strands.map(s => s.pts.slice(0, -1)), ...cords].map(shake),
        n0 = k.strands.length;
      let away = null;
      if (cords.some(q => q.loose)) {
        away = new Set();
        const H = new Hash(0.8 * c),
          b = [Infinity, Infinity, -Infinity, -Infinity];
        R.forEach((P, i) => {
          const n = P.length,
            open = i >= n0 && cords[i - n0].loose;
          for (let j = 0; j < n - (open ? 1 : 0); j++) {
            const p = P[j],
              q = P[(j + 1) % n];
            H.put(p, q, [p, q]);
          }
          for (const p of P) {
            b[0] = min(b[0], p[0]);
            b[1] = min(b[1], p[1]);
            b[2] = max(b[2], p[0]);
            b[3] = max(b[3], p[1]);
          }
        });
        const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
          far = hypot(b[2] - b[0], b[3] - b[1]) / 2 + 2 * c;
        cords.forEach((q, i) => {
          if (!q.loose) return;
          const P = R[n0 + i],
            L = roundabout(P, i, H, m, far, c);
          L.forEach(p => away.add(p));
          R[n0 + i] = [...P, ...L];
        });
      }
      k = lace(
        R,
        c,
        { gaps: doc.gaps, seed: doc.seed, single: doc.single, walls: doc.walls, used },
        k.graph.E.filter(q => q.s),
        n0,
        away,
      );
    }
    if (!doc.raw && k.strands.length)
      k = ease(k, c, { steps: doc.quick ? 16 : 60, stay: regs.length ? p => regs.some(r => r.has(p)) : null });
    return Object.assign(k, { less: !!net.less });
  }
  function pieces(g) {
    const f = g.V.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      },
      S = new Set();
    for (const e of g.E) f[find(e.a)] = find(e.b);
    for (const e of g.E) S.add(find(e.a));
    return S.size;
  }
  function tally(g) {
    // corners, edges, faces and pieces of the graph, faces counted by walking round them
    const E = g.E.filter(e => !e.hub && !e.ghost).map(e => [e.a, e.b]),
      v = new Set(E.flat()).size,
      c = E.length ? pieces({ V: g.V, E: g.E.filter(e => !e.hub && !e.ghost) }) : 0;
    return { V: v, E: E.length, F: E.length ? faces(g.V, E).list.length - (c - 1) : 1, C: c };
  }
  const edgeCrossings = g =>
    crossings(
      g.V,
      g.E.filter(e => !e.hub).map(e => [e.a, e.b]),
    ).length;

  const K = {
    weave,
    sown,
    ease,
    ground,
    loops,
    field,
    levels,
    band,
    smooth,
    panel,
    table,
    ring,
    ringCell,
    liss,
    wave,
    gcd,
    matrix,
    rank2,
    count,
    fit,
    curve,
    outline,
    inside,
    distTo,
    pieces,
    tally,
    edgeCrossings,
    rng,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = K;
  else root.Knot = K;
})(typeof globalThis != 'undefined' ? globalThis : this);
