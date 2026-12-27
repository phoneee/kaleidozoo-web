/* Weaving on surfaces: regular tilings of the sphere, the plane and the hyperbolic plane, tori, and 3D models.
   A point is a 3-vector. Sphere (k = 1): x²+y²+z² = 1. Plane (k = 0): z = 1. Hyperbolic plane (k = -1): z²-x²-y² = 1, z > 0.
   A general model in space has k = 2. Every formula below is the same in all of them, only the inner product changes. */
(function (root) {
  'use strict';
  const K = typeof module != 'undefined' && module.exports ? require('./engine.js') : root.Knot;
  const { PI, sin, cos, tan, sqrt, abs, min, max, floor, round, hypot, acos, sinh, cosh } = Math,
    TAU = 2 * PI,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const shape = (p, q) => Math.sign(4 - (p - 2) * (q - 2)); // 1 sphere, 0 plane, -1 hyperbolic plane
  const dot = (k, a, b) =>
    k > 0 ? a[0] * b[0] + a[1] * b[1] + a[2] * b[2] : k < 0 ? a[2] * b[2] - a[0] * b[0] - a[1] * b[1] : 1;
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    times = (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    e3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len = a => hypot(a[0], a[1], a[2]),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const fix = (k, v) => (k == 2 ? v : k == 0 ? [v[0] / v[2], v[1] / v[2], 1] : times(v, 1 / sqrt(abs(dot(k, v, v))))); // back onto the surface
  const mid = (k, a, b) => (k == 2 ? times(add(a, b), 0.5) : fix(k, add(a, b)));
  const half = (k, c, x) => {
    const d = 2 * dot(k, x, c);
    return fix(k, [d * c[0] - x[0], d * c[1] - x[1], d * c[2] - x[2]]);
  }; // half-turn about c
  const far = (k, a, b) =>
    k == 1 ? acos(clamp(e3(a, b), -1, 1)) : k == -1 ? Math.acosh(max(1, dot(-1, a, b))) : len(sub(a, b));
  const flatten = (k, v) => (k < 0 ? [v[0] / (1 + v[2]), v[1] / (1 + v[2])] : [v[0], v[1]]);
  function toward(k, m, x, n) {
    // unit vector at m, along the surface, pointing to x
    let t = k == 2 ? sub(x, m) : k == 0 ? [x[0] - m[0], x[1] - m[1], 0] : add(x, m, -dot(k, x, m));
    if (k == 2 && n) t = add(t, n, -e3(t, n));
    const l = k == 2 || k == 0 ? len(t) : sqrt(abs(dot(k, t, t)));
    return l > 1e-12 ? times(t, 1 / l) : [1, 0, 0];
  }
  const go = (k, m, t, d) =>
    k == 1 ? add(times(m, cos(d)), t, sin(d)) : k == -1 ? add(times(m, cosh(d)), t, sinh(d)) : add(m, t, d);

  /* ---------- views: turning the sphere, sliding the plane, travelling through the hyperbolic plane ---------- */
  const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])),
    apply = (M, v) => [
      M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
      M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
      M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
    ];
  const one = () => [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    spin = (k, a) => [
      [cos(a), -sin(a), 0],
      [sin(a), cos(a), 0],
      [0, 0, 1],
    ];
  function move(k, d, a) {
    const m =
      k < 0
        ? [
            [cosh(d), 0, sinh(d)],
            [0, 1, 0],
            [sinh(d), 0, cosh(d)],
          ]
        : k == 0
          ? [
              [1, 0, d],
              [0, 1, 0],
              [0, 0, 1],
            ]
          : [
              [cos(d), 0, sin(d)],
              [0, 1, 0],
              [-sin(d), 0, cos(d)],
            ];
    return mul(spin(k, a), mul(m, spin(k, -a)));
  } // the middle goes distance d in direction a
  const carry = (a, b) => {
    const T = z => move(-1, 2 * Math.atanh(min(0.96, hypot(z[0], z[1]))), Math.atan2(z[1], z[0]));
    return mul(T(b), T([-a[0], -a[1]]));
  }; // the motion of the hyperbolic plane that takes the place a of the disc to b, by way of the middle
  function tidy(k, M) {
    // rounding errors pile up over a long drag: make the matrix a true motion again
    if (k == 0 || (k == 2 && !M)) return M;
    const c = i => [M[0][i], M[1][i], M[2][i]],
      K1 = k == 2 ? 1 : k,
      z = fix(K1, c(2));
    let x = c(0);
    x = add(x, z, -dot(K1, x, z) * (K1 < 0 ? 1 : 1));
    x = times(x, 1 / sqrt(abs(dot(K1, x, x))));
    const q =
        K1 > 0
          ? cross(z, x)
          : (() => {
              const n = cross(z, x);
              return [-n[0], -n[1], n[2]];
            })(),
      l = sqrt(abs(dot(K1, q, q))),
      y0 = c(1),
      s = dot(K1, times(q, 1 / l), y0) * (K1 < 0 ? -1 : 1) < 0 ? -1 : 1,
      y = times(q, s / l);
    return [0, 1, 2].map(i => [x[i], y[i], z[i]]);
  }

  /* ---------- surfaces cut into tiles ---------- */
  class Pool {
    constructor(k, e) {
      this.k = k;
      this.e = e;
      this.m = new Map();
      this.V = [];
    }
    find(v) {
      const c = this.k < 0 ? flatten(-1, v) : v,
        e = this.e,
        q = c.map(x => floor(x / e)),
        n = q.length;
      for (let i = 0; i < 3 ** n; i++) {
        let j = i,
          s = '';
        for (let d = 0; d < n; d++) {
          s += q[d] + (j % 3) - 1 + ',';
          j = (j / 3) | 0;
        }
        const l = this.m.get(s);
        if (l)
          for (const u of l) {
            const w = this.k < 0 ? flatten(-1, this.V[u]) : this.V[u];
            if (c.every((x, d) => abs(x - w[d]) < e)) return u;
          }
      }
      return -1;
    }
    add(v) {
      const f = this.find(v);
      if (f >= 0) return f;
      const c = this.k < 0 ? flatten(-1, v) : v,
        s = c.map(x => floor(x / this.e) + ',').join(''),
        i = this.V.length;
      this.V.push(v);
      this.m.has(s) ? this.m.get(s).push(i) : this.m.set(s, [i]);
      return i;
    }
  }
  function tiling(p, q, o = {}) {
    // p-sided tiles, q at every corner; grown outwards from one tile by half-turns about the middles of its sides
    if (o.rect) {
      const [m, n] = o.rect,
        V = [],
        F = [];
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) V.push([i - n / 2, j - m / 2, 1]);
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const a = j * (n + 1) + i;
          F.push([a, a + 1, a + n + 2, a + n + 1]);
        }
      return { k: 0, V, F, p: 4, q: 4, side: 1 };
    }
    const k = shape(p, q),
      c = 1 / (tan(PI / p) * tan(PI / q)),
      s = k ? sqrt(abs(1 - c * c)) : 1,
      z = k ? c : 1,
      turn0 = -PI / 2 + PI / p,
      first = Array.from({ length: p }, (_, i) => {
        const a = turn0 + (i * TAU) / p;
        return [s * cos(a), s * sin(a), z];
      }),
      want = o.edges || 400;
    const pool = new Pool(k, k < 0 ? 2e-5 : 1e-5),
      centres = new Pool(k, k < 0 ? 2e-5 : 1e-5),
      T = [],
      heap = [],
      O = [0, 0, 1],
      push = (c, P, up) => {
        let d, z;
        if (o.map) {
          if (k < 0) {
            const D = P.map(v => flatten(k, v));
            if (D.some((u, i) => !(hypot(u[0] - D[(i + 1) % p][0], u[1] - D[(i + 1) % p][1]) > 1e-4))) return;
          }
          const w = flatten(k, c),
            u = up ? up.w : [0, 0];
          z = o.map.map(w, u, up ? up.z : o.map.centre);
          const g = o.map.rate(w, z);
          d = -hypot(g[0], g[1]) / (1 + c[2]);
          up = { w, z };
        } else d = far(k, O, c);
        let i = heap.length;
        heap.push([d, c, P, up]);
        while (i) {
          const j = (i - 1) >> 1;
          if (heap[j][0] <= heap[i][0]) break;
          [heap[i], heap[j]] = [heap[j], heap[i]];
          i = j;
        }
      },
      pop = () => {
        const r = heap[0],
          l = heap.pop();
        if (heap.length) {
          heap[0] = l;
          let i = 0;
          for (;;) {
            let j = 2 * i + 1;
            if (j >= heap.length) break;
            if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
            if (heap[i][0] <= heap[j][0]) break;
            [heap[i], heap[j]] = [heap[j], heap[i]];
            i = j;
          }
        }
        return r;
      };
    centres.add(O);
    push(O, first);
    const stop = k > 0 ? 1e9 : o.map ? o.most || 1500 : (want * 2.6) / p + 3 * p * q;
    while (heap.length && T.length < stop) {
      const [d, c, P, up] = pop();
      if (o.map && -d < o.least) break;
      T.push({ d, f: P.map(v => pool.add(v)) });
      for (let i = 0; i < p; i++) {
        const h = mid(k, P[i], P[(i + 1) % p]),
          c2 = half(k, h, c);
        if (centres.find(c2) >= 0) continue;
        centres.add(c2);
        push(
          c2,
          P.map(v => half(k, h, v)),
          up,
        );
      }
    }
    let F = T.map(t => t.f),
      shell = T.map(() => 0);
    if (k < 1 && !o.map) {
      const seen = new Set();
      let inner = 0,
        cut = 1,
        i = 0,
        r = 0;
      while (i < T.length) {
        let j = i,
          add_ = 0;
        const now = [];
        while (j < T.length && T[j].d < T[i].d + 1e-6) {
          const f = T[j].f;
          for (let a = 0; a < p; a++) {
            const x = f[a],
              y = f[(a + 1) % p],
              e = x < y ? x + '_' + y : y + '_' + x;
            if (seen.has(e)) add_++;
            else {
              seen.add(e);
              now.push(e);
            }
          }
          shell[j] = r;
          j++;
        }
        if (j == T.length && heap.length) break;
        if (inner + add_ > want && r > 1) break;
        inner += add_;
        cut = j;
        i = j;
        r++;
      }
      F = F.slice(0, cut);
      shell = shell.slice(0, cut);
    } // whole shells only, so the edge of the patch is as round as it can be
    const id = new Map(),
      V = [];
    F = F.map(f =>
      f.map(v => {
        if (!id.has(v)) {
          id.set(v, V.length);
          V.push(pool.V[v]);
        }
        return id.get(v);
      }),
    );
    return { k, V, F, p, q, shell, side: far(k, first[0], first[1]) };
  }
  function torus(a, b, R = 1, r = 0.44) {
    const V = [],
      F = [],
      n = (i, j) => (i % a) * b + (j % b);
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        const u = (i * TAU) / a,
          v = (j * TAU) / b,
          w = (R + r * cos(v)) / (R + r);
        V.push([w * cos(u), w * sin(u), (r * sin(v)) / (R + r)]);
      }
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) F.push([n(i, j), n(i + 1, j), n(i + 1, j + 1), n(i, j + 1)]);
    return { k: 2, V, F };
  }
  function truncate(m, t = 1 / 3) {
    const H = topo(m),
      at = new Map(),
      V = [],
      v = h => {
        if (!at.has(h)) {
          at.set(h, V.length);
          const a = m.V[H.from[h]],
            b = m.V[H.to[h]];
          V.push(m.k == 1 ? fix(1, add(times(a, 1 - t), b, t)) : add(times(a, 1 - t), b, t));
        }
        return at.get(h);
      },
      F = m.F.map((f, i) => {
        const o = [];
        let h = H.first[i];
        do {
          o.push(v(h), v(H.twin[h]));
          h = H.next[h];
        } while (h != H.first[i]);
        return o;
      }),
      seen = new Set();
    for (let h = 0; h < H.from.length; h++) {
      if (seen.has(H.from[h])) continue;
      seen.add(H.from[h]);
      const o = [];
      let g = h;
      do {
        o.push(v(g));
        g = H.next[H.twin[g]];
      } while (g != h);
      F.push(o.reverse());
    }
    return { k: m.k, V, F };
  } // cut the corners off: an icosahedron becomes the football
  function refine(m) {
    // every tile with n sides becomes n four-sided ones
    const H = topo(m),
      V = m.V.map(v => v.slice()),
      E = H.E.map(e => {
        V.push(mid(m.k, m.V[e.a], m.V[e.b]));
        return V.length - 1;
      }),
      F = [];
    m.F.forEach((f, i) => {
      V.push(H.C[i]);
      const c = V.length - 1;
      let h = H.first[i];
      do {
        F.push([H.to[h], E[H.eid[H.next[h]]], c, E[H.eid[h]]]);
        h = H.next[h];
      } while (h != H.first[i]);
    });
    return { k: m.k, V, F };
  }
  function obj(text) {
    // vertices and faces of a Wavefront OBJ file; nothing else in the file is used
    const P = [],
      raw = [],
      pool = [];
    for (const l of text.split(/\r?\n/)) {
      const w = l.trim().split(/\s+/);
      if (w[0] == 'v') P.push(w.slice(1, 4).map(Number));
      else if (w[0] == 'f') {
        const f = w.slice(1).map(x => {
          const i = parseInt(x);
          return i < 0 ? P.length + i : i - 1;
        });
        if (f.length > 2) raw.push(f);
      }
      if (raw.length > 6000) throw Error('too many faces');
    }
    if (!raw.length || P.some(p => !p.every(Number.isFinite))) throw Error('no faces');
    const lo = [0, 1, 2].map(i => P.reduce((a, p) => min(a, p[i]), Infinity)),
      hi = [0, 1, 2].map(i => P.reduce((a, p) => max(a, p[i]), -Infinity)),
      c = lo.map((x, i) => (x + hi[i]) / 2),
      r = P.reduce((a, p) => max(a, len(sub(p, c))), 0) || 1,
      key = new Map(),
      id = P.map(p => {
        const v = times(sub(p, c), 1 / r),
          s = v.map(x => round(x * 1e5)).join();
        if (!key.has(s)) {
          key.set(s, pool.length);
          pool.push([v[0], -v[1], -v[2]]);
        }
        return key.get(s);
      }); // y up in the file, y down on a screen: a half-turn about x
    let F = raw
      .map(f =>
        f
          .map(i => {
            if (!(i in id)) throw Error('bad face');
            return id[i];
          })
          .filter((v, i, l) => v != l[(i + 1) % l.length]),
      )
      .filter(f => f.length > 2 && new Set(f).size == f.length);
    const by = new Map();
    F.forEach((f, i) =>
      f.forEach((a, j) => {
        const b = f[(j + 1) % f.length],
          s = a < b ? a + '_' + b : b + '_' + a;
        by.has(s) ? by.get(s).push(i) : by.set(s, [i]);
      }),
    );
    const bad = new Set();
    for (const l of by.values()) if (l.length > 2) l.slice(2).forEach(i => bad.add(i)); // three sheets on one side is not a surface: keep two
    const done = new Uint8Array(F.length),
      has = (f, a, b) => f.some((v, i) => v == a && f[(i + 1) % f.length] == b);
    F.forEach((_, s) => {
      if (done[s] || bad.has(s)) return;
      done[s] = 1;
      const part = [s];
      for (let z = 0; z < part.length; z++) {
        const f = F[part[z]];
        f.forEach((a, j) => {
          const b = f[(j + 1) % f.length];
          for (const g of by.get(a < b ? a + '_' + b : b + '_' + a))
            if (!done[g] && !bad.has(g)) {
              if (has(F[g], a, b)) F[g].reverse();
              done[g] = 1;
              part.push(g);
            }
        });
      }
      let vol = 0;
      for (const i of part) {
        const f = F[i];
        for (let j = 1; j + 1 < f.length; j++) vol += e3(pool[f[0]], cross(pool[f[j]], pool[f[j + 1]]));
      }
      if (vol < 0) for (const i of part) F[i].reverse();
    }); // neighbours face the same way, and outwards
    F = F.filter((_, i) => !bad.has(i));
    const into = new Map(),
      dir = new Set();
    F = F.filter(f => {
      const s = f.map((a, j) => a + '_' + f[(j + 1) % f.length]);
      if (s.some(x => dir.has(x))) return false;
      s.forEach(x => dir.add(x));
      return true;
    });
    if (!F.length) throw Error('no faces');
    for (const f of F)
      f.forEach((a, j) => {
        const b = f[(j + 1) % f.length];
        if (!dir.has(b + '_' + a)) into.has(b) ? into.get(b).push(a) : into.set(b, [a]);
      });
    const solid = F.length;
    for (const b0 of [...into.keys()])
      while ((into.get(b0) || []).length) {
        const loop = [b0];
        let b = b0;
        for (;;) {
          const l = into.get(b);
          if (!l || !l.length) break;
          b = l.pop();
          if (b == b0) break;
          const back = loop.indexOf(b);
          if (back >= 0) {
            const part = loop.splice(back);
            if (part.length > 2) F.push(part);
          }
          loop.push(b);
        }
        if (b == b0 && loop.length > 2) F.push(loop);
      } // each hole gets a lid
    const ids = new Map(),
      V = [];
    F = F.map(f =>
      f.map(v => {
        if (!ids.has(v)) {
          ids.set(v, V.length);
          V.push(pool[v]);
        }
        return ids.get(v);
      }),
    );
    return { k: 2, V, F, solid };
  }
  function topo(m) {
    // directed sides, their partners across, and the middles of tiles and sides
    if (m.t) return m.t;
    const from = [],
      to = [],
      face = [],
      next = [],
      prev = [],
      first = [],
      key = new Map();
    m.F.forEach((f, i) => {
      const s = from.length,
        n = f.length;
      first.push(s);
      f.forEach((a, j) => {
        key.set(a + '_' + f[(j + 1) % n], s + j);
        from.push(a);
        to.push(f[(j + 1) % n]);
        face.push(i);
        next.push(s + ((j + 1) % n));
        prev.push(s + ((j + n - 1) % n));
      });
    });
    const twin = from.map((a, h) => {
        const t = key.get(to[h] + '_' + a);
        return t == null ? -1 : t;
      }),
      eid = new Int32Array(from.length),
      E = [];
    for (let h = 0; h < from.length; h++)
      if (twin[h] < 0 || h < twin[h]) {
        eid[h] = E.length;
        if (twin[h] >= 0) eid[twin[h]] = E.length;
        E.push({ a: from[h], b: to[h], h, t: twin[h] });
      }
    const C = m.F.map(f => {
        let c = [0, 0, 0];
        for (const v of f) c = add(c, m.V[v]);
        return m.k == 2 ? times(c, 1 / f.length) : fix(m.k, c);
      }),
      M = E.map(e => mid(m.k, m.V[e.a], m.V[e.b]));
    let N = null;
    if (m.k == 1) N = M;
    else if (m.k == 2) {
      const fn = m.F.map(f => {
        let n = [0, 0, 0];
        f.forEach((v, i) => (n = add(n, cross(m.V[v], m.V[f[(i + 1) % f.length]]))));
        return times(n, 1 / (len(n) || 1));
      });
      m.fn = fn;
      N = E.map(e => {
        const n = e.t < 0 ? fn[face[e.h]] : add(fn[face[e.h]], fn[face[e.t]]),
          l = len(n);
        return l > 1e-6 ? times(n, 1 / l) : fn[face[e.h]];
      });
    }
    return Object.defineProperty(m, 't', { value: { from, to, face, next, prev, first, twin, eid, E, C, M, N } }).t;
  }

  /* ---------- the weave itself ---------- */
  const hob = (t, f) =>
    clamp(
      (2 + Math.SQRT2 * (sin(t) - sin(f) / 16) * (sin(f) - sin(t) / 16) * (cos(t) - cos(f))) /
        (3 * (1 + ((sqrt(5) - 1) / 2) * cos(t) + ((3 - sqrt(5)) / 2) * cos(f))),
      0.2,
      1.4,
    );
  function weave(m, o = {}) {
    // o.open: 0 crossing, 1 strands run along the side, 2 strands run across it
    const H = topo(m),
      k = m.k,
      n = H.from.length,
      st = H.E.map((e, i) => (e.t < 0 ? 1 : (o.open && o.open[i]) || 0)),
      steps = o.steps || 8;
    const trace = () => {
      const seen = new Uint8Array(n),
        out = [];
      for (let s = 0; s < n; s++) {
        if (seen[s]) continue;
        const S = [];
        let c = s,
          f = 1;
        do {
          seen[c] = 1;
          S.push([c, f]);
          const h = f ? H.next[c] : c,
            b = !f,
            e = H.eid[h],
            t = H.twin[h],
            z = st[e]; // arrive at side h, on its far end (b) or near end
          if (z == 0) {
            if (b) {
              c = t;
              f = 1;
            } else {
              c = H.prev[t];
              f = 0;
            }
          } else if (z == 1) {
            if (b) {
              c = H.prev[h];
              f = 0;
            } else {
              c = h;
              f = 1;
            }
          } else if (b) {
            c = H.prev[t];
            f = 0;
          } else {
            c = t;
            f = 1;
          }
        } while (c != s || !f);
        out.push(S);
      }
      return out;
    };
    let W = trace();
    if (o.single && W.length > 1) {
      const who = H.E.map(() => []);
      W.forEach((S, i) => {
        for (const [c, f] of S) {
          const e = H.eid[f ? c : H.next[c]];
          if (!st[e]) who[e].push(i);
        }
      });
      const up = W.map((_, i) => i),
        find = i => {
          while (up[i] != i) i = up[i] = up[up[i]];
          return i;
        },
        R = K.rng(o.seed || 7),
        L = H.E.map((_, i) => i)
          .filter(i => !st[i])
          .map(i => [R(), i])
          .sort((a, b) => a[0] - b[0]);
      for (const [, i] of L) {
        const a = find(who[i][0]),
          b = find(who[i][1]);
        if (a == b) continue;
        up[a] = b;
        st[i] = 1 + (R() < 0.5);
      }
      W = trace();
    } // opening a crossing of two different strands always joins them
    const Tb = new Array(n),
      Ta = new Array(n),
      Mh = h => H.M[H.eid[h]],
      Nh = h => H.N && H.N[H.eid[h]];
    for (let h = 0; h < n; h++) {
      Tb[h] = toward(k, Mh(h), Mh(H.next[h]), Nh(h));
      Ta[h] = toward(k, Mh(h), Mh(H.prev[h]), Nh(h));
    }
    const size = H.E.map((e, i) => {
        const a = far(k, H.M[i], H.C[H.face[e.h]]),
          b = e.t < 0 ? a : far(k, H.M[i], H.C[H.face[e.t]]),
          l = far(k, m.V[e.a], m.V[e.b]);
        return min(2 * min(a, b), l);
      }),
      norm = v => {
        const l = k == 0 || k == 2 ? len(v) : sqrt(abs(dot(k, v, v)));
        return l > 1e-9 ? times(v, 1 / l) : null;
      };
    const port = (h, b) => {
      const e = H.eid[h],
        M = H.M[e],
        N = H.N && H.N[e],
        t = H.twin[h];
      if (!st[e]) {
        const u = b ? Tb : Ta;
        return [M, norm(sub(u[h], u[t])) || u[h]];
      }
      const E = toward(k, M, m.V[H.to[h]], N),
        c = H.C[H.face[h]],
        q = toward(k, M, c, N),
        z = k == 2 || k == 0 ? e3(q, E) : dot(k, q, E) * (k < 0 ? -1 : 1),
        F = norm(add(q, E, -z)) || q;
      if (st[e] == 1)
        return [
          go(k, M, F, (t < 0 ? 0.3 : 0.52) * min(far(k, M, c), 0.9 * far(k, m.V[H.from[h]], m.V[H.to[h]]))),
          b ? E : times(E, -1),
        ];
      return [go(k, M, E, (b ? 1 : -1) * 0.27 * far(k, m.V[H.from[h]], m.V[H.to[h]])), F];
    };
    const arcs = new Array(n),
      det = (a, b, c) => e3(a, cross(b, c));
    const arc = c => {
      if (arcs[c]) return arcs[c];
      const h2 = H.next[c],
        [A, d] = port(c, true),
        [B, g] = port(h2, false),
        L = far(k, A, B),
        nA = k == 1 ? A : k == 2 ? Nh(c) : [0, 0, 1],
        nB = k == 1 ? B : k == 2 ? Nh(h2) : [0, 0, 1],
        u = toward(k, A, B, k == 2 ? nA : null),
        v = toward(k, B, A, k == 2 ? nB : null),
        ang = (n, x, y, P) => {
          const c_ = k == 2 || k == 0 ? e3(x, y) : dot(k, x, y) * (k < 0 ? -1 : 1),
            s = k < 0 ? det(P, x, y) : det(n, x, y);
          return Math.atan2(s, c_);
        },
        t = ang(nA, u, d, A),
        f = -ang(nB, v, g, B),
        P = add(A, d, L * hob(t, f)),
        Q = add(B, g, L * hob(f, t)),
        e = H.eid[c],
        e2 = H.eid[h2],
        hA = st[e] ? 0 : 1,
        hB = st[e2] ? 0 : -1,
        pts = [],
        hg = [],
        nr = [],
        sc = [];
      for (let i = 0; i <= steps; i++) {
        const x = i / steps,
          y = 1 - x,
          X = add(add(times(A, y * y * y), P, 3 * y * y * x), add(times(Q, 3 * y * x * x), B, x * x * x)),
          w = 0.5 - 0.5 * cos(PI * x);
        pts.push(fix(k, X));
        hg.push(hA + (hB - hA) * w);
        sc.push(size[e] + (size[e2] - size[e]) * w);
        if (k == 2) {
          const q = add(times(nA, 1 - w), nB, w),
            l = len(q);
          nr.push(l > 1e-6 ? times(q, 1 / l) : nA);
        }
      }
      return (arcs[c] = { pts, hg, nr, sc });
    };
    const mean = size.reduce((a, b) => a + b, 0) / size.length,
      strands = W.map(S => {
        const pts = [],
          hg = [],
          nr = [],
          sc = [],
          cr = [];
        for (const [c, f] of S) {
          const a = arc(c),
            h = f ? c : H.next[c],
            e = H.eid[h];
          if (!st[e]) cr.push({ i: pts.length, e, over: !!f });
          for (let i = 0; i < steps; i++) {
            const j = f ? i : steps - i;
            pts.push(a.pts[j]);
            hg.push(a.hg[j]);
            sc.push(a.sc[j] / mean);
            if (k == 2) nr.push(a.nr[j]);
          }
        }
        return {
          pts,
          hgt: hg,
          scale: sc,
          ...(k == 2 ? { nrm: nr } : {}),
          cross: cr,
          closed: true,
          node: steps,
          turns: S.map(([c, f], i) => (st[H.eid[f ? c : H.next[c]]] ? i * steps : -1)).filter(i => i >= 0),
        };
      });
    return { k, mesh: m, strands, E: H.E.map((e, i) => ({ ...e, s: st[i], m: H.M[i] })), size: mean, steps };
  }
  const count = (m, w) => {
    const H = topo(m);
    return m.k == 1
      ? K.count({ V: m.V, E: w.E.map(e => ({ a: e.a, b: e.b, s: e.s })) })
      : K.count({
          V: H.C,
          E: w.E.filter(e => e.t >= 0).map(e => ({ a: H.face[e.h], b: H.face[e.t], s: e.s ? 3 - e.s : 0 })),
        });
  }; // corners joined by sides on a sphere, tiles joined across sides on a patch
  function scatter(m, density, seed = 1) {
    // open crossings here and there, but always in whole sets that the turning symmetry permutes, and never two at one corner
    const H = topo(m),
      k = m.k,
      R = K.rng(seed),
      n = m.k == 2 ? 1 : m.p || 1,
      pool = new Pool(k, 1e-4),
      id = H.M.map(v => pool.add(v)),
      who = new Map(id.map((x, i) => [x, i])),
      M = spin(k, TAU / n),
      seen = new Set(),
      sets = [];
    H.E.forEach((e, i) => {
      if (seen.has(i)) return;
      const S = [];
      let j = i;
      for (let z = 0; z < n && !seen.has(j); z++) {
        seen.add(j);
        S.push(j);
        const f = n > 1 ? pool.find(apply(M, H.M[j])) : -1;
        if (f < 0 || !who.has(f)) break;
        j = who.get(f);
      }
      sets.push([R(), S]);
    });
    const st = H.E.map(() => 0),
      used = new Set();
    for (const [, S] of sets.sort((a, b) => a[0] - b[0])) {
      if (R() > density || S.some(i => H.E[i].t < 0) || (n > 1 && S.length != n && k < 1)) continue;
      const v = S.flatMap(i => [H.E[i].a, H.E[i].b]);
      if (new Set(v).size < v.length || v.some(x => used.has(x))) continue;
      v.forEach(x => used.add(x));
      const s = 1 + (R() < 0.5);
      S.forEach(i => (st[i] = s));
    }
    return st;
  }

  const split = L =>
    L.flatMap(s => {
      const t = s.turns;
      if (!s.closed || !t || t.length < 1) return [s];
      const n = (s.pts || s.X).length,
        o = [],
        take = (a, b, i) => {
          const j = z => ((z % n) + n) % n,
            r = {
              closed: false,
              node: s.node,
              turns: [],
              cross: s.cross
                .map(c => ({ ...c, i: (((c.i - a) % n) + n) % n }))
                .filter(c => c.i <= b - a)
                .sort((x, y) => x.i - y.i),
            };
          for (const key of ['pts', 'hgt', 'nrm', 'scale', 'X', 'Y', 'S'])
            if (s[key]) r[key] = Array.from({ length: b - a + 1 }, (_, z) => s[key][j(a + z)]);
          return r;
        };
      t.forEach((a, i) => {
        let b = t[(i + 1) % t.length];
        if (b <= a) b += n;
        o.push(take(a, b));
      });
      return o;
    }); // one piece for every straight band: strands are cut where they turn back at a wall or a gap

  /* ---------- a tiling pressed into any outline without changing an angle ---------- */
  function conformal(P, a) {
    // the map from the unit disc onto the inside of the closed outline P, taking 0 to a (Riemann mapping, by point charges outside the outline)
    const n = P.length,
      L = [0];
    for (let i = 0; i < n; i++) {
      const b = P[(i + 1) % n];
      L.push(L[i] + hypot(b[0] - P[i][0], b[1] - P[i][1]));
    }
    let area = 0;
    for (let i = 0; i < n; i++) {
      const b = P[(i + 1) % n];
      area += P[i][0] * b[1] - b[0] * P[i][1];
    }
    const out = area > 0 ? 1 : -1,
      len_ = L[n];
    const at = s => {
      s = ((s % len_) + len_) % len_;
      let lo = 0,
        hi = n;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        L[m] <= s ? (lo = m) : (hi = m);
      }
      const A = P[lo],
        B = P[(lo + 1) % n],
        t = (s - L[lo]) / (L[lo + 1] - L[lo] || 1),
        d = hypot(B[0] - A[0], B[1] - A[1]) || 1;
      return [
        A[0] + (B[0] - A[0]) * t,
        A[1] + (B[1] - A[1]) * t,
        ((B[1] - A[1]) / d) * out,
        (-(B[0] - A[0]) / d) * out,
      ];
    };
    const N = 132,
      Mx = 330,
      src = [],
      inside = (x, y) => K.inside(P, [x, y]);
    for (let i = 0; i < N; i++) {
      const q = at((i * len_) / N);
      let d = (len_ / N) * 3;
      for (
        let z = 0;
        z < 6 &&
        (inside(q[0] + q[2] * d, q[1] + q[3] * d) || K.distTo(P, [q[0] + q[2] * d, q[1] + q[3] * d], true) < d * 0.5);
        z++
      )
        d *= 0.6;
      src.push([q[0] + q[2] * d, q[1] + q[3] * d]);
    }
    const m = N + 1,
      A = Array.from({ length: m }, () => new Float64Array(m + 1));
    for (let i = 0; i < Mx; i++) {
      const q = at(((i + 0.37) * len_) / Mx),
        r = new Float64Array(m);
      r[0] = 1;
      for (let j = 0; j < N; j++) r[j + 1] = Math.log((hypot(q[0] - src[j][0], q[1] - src[j][1]) / len_) * 6);
      const b = -Math.log(hypot(q[0] - a[0], q[1] - a[1]));
      for (let x = 0; x < m; x++) {
        for (let y = x; y < m; y++) A[x][y] += r[x] * r[y];
        A[x][m] += r[x] * b;
      }
    }
    let tr = 0;
    for (let x = 0; x < m; x++) tr += A[x][x];
    for (let x = 0; x < m; x++) {
      for (let y = 0; y < x; y++) A[x][y] = A[y][x];
      A[x][x] += (tr / m) * 1e-9;
    }
    for (let c = 0; c < m; c++) {
      let p = c;
      for (let r = c + 1; r < m; r++) if (abs(A[r][c]) > abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = c + 1; r < m; r++) {
        const f = A[r][c] / A[c][c];
        if (f) for (let y = c; y <= m; y++) A[r][y] -= f * A[c][y];
      }
    }
    const x = new Float64Array(m);
    for (let c = m - 1; c >= 0; c--) {
      let s = A[c][m];
      for (let y = c + 1; y < m; y++) s -= A[c][y] * x[y];
      x[c] = s / A[c][c];
    } // least squares: log|f| = 0 on the outline
    const logf = z => {
        let u = x[0] + Math.log(hypot(z[0] - a[0], z[1] - a[1]) || 1e-300);
        for (let j = 0; j < N; j++) u += x[j + 1] * Math.log((hypot(z[0] - src[j][0], z[1] - src[j][1]) / len_) * 6);
        return u;
      },
      near0 = Math.exp(logf([a[0] + len_ * 1e-7, a[1]])) / (len_ * 1e-7); // |f'(a)|
    const rate = (w, z) => {
      let sx = 0,
        sy = 0;
      for (let j = 0; j < N; j++) {
        const dx = z[0] - src[j][0],
          dy = z[1] - src[j][1],
          q = x[j + 1] / (dx * dx + dy * dy);
        sx += dx * q;
        sy -= dy * q;
      }
      const dx = z[0] - a[0],
        dy = z[1] - a[1],
        r2 = dx * dx + dy * dy,
        wr = hypot(w[0], w[1]);
      if (wr < 1e-6 || r2 < 1e-18) return [1 / near0, 0];
      const tx = dx / r2 + sx,
        ty = -dy / r2 + sy,
        qx = w[0] * tx - w[1] * ty,
        qy = w[0] * ty + w[1] * tx,
        q2 = qx * qx + qy * qy;
      return [qx / q2, -qy / q2];
    }; // dz/dw
    const cm = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]],
      step = (w, z, w2) => {
        const h = [w2[0] - w[0], w2[1] - w[1]],
          k1 = cm(rate(w, z), h),
          wm = [w[0] + h[0] / 2, w[1] + h[1] / 2],
          k2 = cm(rate(wm, [z[0] + k1[0] / 2, z[1] + k1[1] / 2]), h),
          k3 = cm(rate(wm, [z[0] + k2[0] / 2, z[1] + k2[1] / 2]), h),
          k4 = cm(rate(w2, [z[0] + k3[0], z[1] + k3[1]]), h);
        return [z[0] + (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, z[1] + (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6];
      };
    const map = (w, w0 = [0, 0], z0 = a) => {
      const d = hypot(w[0] - w0[0], w[1] - w0[1]),
        rim = max(0.02, 1 - max(hypot(...w), hypot(...w0))),
        n = max(1, Math.ceil(d / (rim * 0.5)));
      let z = z0,
        p = w0;
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          q = [w0[0] + (w[0] - w0[0]) * t, w0[1] + (w[1] - w0[1]) * t];
        z = step(p, z, q);
        p = q;
      }
      return z;
    };
    return { map, rate, back: z => Math.exp(logf(z)), centre: a };
  }

  function fillShape(P, p, q, o = {}) {
    // a {p, q} weave inside the closed outline P; o.least: smallest tile in drawing units
    let lo = [Infinity, Infinity],
      hi = [-Infinity, -Infinity];
    for (const v of P) {
      lo = [min(lo[0], v[0]), min(lo[1], v[1])];
      hi = [max(hi[0], v[0]), max(hi[1], v[1])];
    }
    let a = o.centre,
      best = -1;
    if (!a)
      for (let i = 1; i < 28; i++)
        for (let j = 1; j < 28; j++) {
          const v = [lo[0] + ((hi[0] - lo[0]) * i) / 28, lo[1] + ((hi[1] - lo[1]) * j) / 28];
          if (!K.inside(P, v)) continue;
          const d = K.distTo(P, v, true);
          if (d > best) {
            best = d;
            a = v;
          }
        }
    if (!a) return null;
    const f0 = conformal(P, a),
      tc = cos(o.turn || 0),
      ts = sin(o.turn || 0),
      rt = w => [w[0] * tc - w[1] * ts, w[0] * ts + w[1] * tc],
      f = o.turn
        ? { map: (w, u, z) => f0.map(rt(w), u && rt(u), z), rate: (w, z) => f0.rate(rt(w), z), centre: a }
        : f0,
      side = 2 * Math.acosh(max(1, cos(PI / p) / sin(PI / q))),
      m = tiling(p, q, { map: f, least: (o.least || 7) / side, most: o.most || 1600 }),
      w = weave(m, { single: o.single, open: o.gaps ? scatter({ ...m, p: 1, t: undefined }, o.gaps, o.seed) : null });
    const home = v => {
        const d = 1 / (1 + v[2]);
        return [v[0] * d, v[1] * d];
      },
      L = w.strands.map(s => {
        const X = [],
          Y = [],
          Z = [];
        let u = [0, 0],
          z = a;
        for (let i = 0; i < s.pts.length; i++) {
          const v = s.pts[i],
            q = home(v);
          if (i % (s.node * 6) == 0) {
            u = [0, 0];
            z = a;
          }
          const t = f.map(q, u, z),
            g = f.rate(q, t);
          X.push(t[0]);
          Y.push(t[1]);
          Z.push(hypot(g[0], g[1]) / (1 + v[2]));
          u = q;
          z = t;
        }
        return { X, Y, S: Z, cross: s.cross, closed: true, turns: s.turns, node: s.node };
      }),
      top = max(...L.map(s => s.S.reduce((x, y) => max(x, y), 0)));
    L.forEach(s => (s.S = s.S.map(v => v / top)));
    return { strands: L, unit: w.size * top, w, mesh: m, centre: a, f };
  }

  /* ---------- journeys through a tiling ---------- */
  const flipT = (k, c) => {
    const j = k < 0 ? [-c[0], -c[1], c[2]] : c;
    return k == 0
      ? [
          [-1, 0, 2 * c[0]],
          [0, -1, 2 * c[1]],
          [0, 0, 1],
        ]
      : [0, 1, 2].map(a => [0, 1, 2].map(b => 2 * c[a] * j[b] - (a == b ? 1 : 0)));
  }; // the half-turn about c as a matrix
  function glide(m) {
    // t -> the motion t of the way along a band; t = 1 lands the tiling on itself (two half-turns make a slide)
    const k = m.k,
      V = m.F[0].map(i => m.V[i]),
      a = mid(k, V[0], V[1]),
      b = mid(k, V[1], V[2]),
      d = far(k, a, b),
      H = flipT(k, a);
    return t => {
      const x = t * d,
        c =
          k < 0
            ? fix(k, add(times(a, sinh(d - x)), b, sinh(x)))
            : k > 0
              ? fix(k, add(times(a, sin(d - x)), b, sin(x)))
              : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 1];
      return mul(flipT(k, c), H);
    };
  }
  function frame(k, c, v) {
    const e = toward(k, c, v),
      n = cross(c, e),
      f = k < 0 ? [n[0], n[1], -n[2]] : n;
    return [0, 1, 2].map(i => [e[i], f[i], c[i]]);
  }
  function recentre(m, M) {
    // the same picture seen from the first tile again: only sensible while the pattern has no gaps
    const H = topo(m);
    let b = 0,
      d = Infinity;
    H.C.forEach((c, i) => {
      const z = apply(M, c)[2];
      if (z < d - 1e-9) {
        d = z;
        b = i;
      }
    });
    if (!b) return M;
    const F = i => frame(m.k, H.C[i], m.V[m.F[i][0]]),
      A = F(0),
      J = m.k < 0 ? [-1, -1, 1] : [1, 1, 1],
      inv = [0, 1, 2].map(i => [0, 1, 2].map(j => J[i] * A[j][i] * J[j]));
    return tidy(m.k, mul(M, mul(F(b), inv)));
  }
  function tint(L, T, n) {
    // colours for straight bands that a slide T carries onto one another: each band is known by the pole of its line
    const pole = (a, b) => {
        const c = cross(a, b),
          v = [-c[0], -c[1], c[2]],
          l = sqrt(abs(dot(-1, v, v))) || 1,
          s = (abs(v[0]) > 1e-7 * l ? v[0] : abs(v[1]) > 1e-7 * l ? v[1] : v[2]) < 0 ? -1 : 1;
        return times(v, s / l);
      },
      key = v => {
        const s = (abs(v[0]) > 1e-5 ? v[0] : abs(v[1]) > 1e-5 ? v[1] : v[2]) < 0 ? -1 : 1,
          g = 1 / (1 + abs(v[2]));
        return v.map(x => round(s * x * g * 2e4)).join();
      },
      by = new Map(),
      P = L.map(s => {
        const c = s.cross,
          i = c.length >> 1;
        return c.length > 1 ? pole(s.pts[c[i - 1].i], s.pts[c[i].i]) : null;
      });
    const near = v => {
      const s = (abs(v[0]) > 1e-5 ? v[0] : abs(v[1]) > 1e-5 ? v[1] : v[2]) < 0 ? -1 : 1,
        g = (s * 2e4) / (1 + abs(v[2])),
        q = v.map(x => round(x * g));
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++)
          for (let c = -1; c < 2; c++) {
            const i = by.get([q[0] + a, q[1] + b, q[2] + c].join());
            if (i != null) return i;
          }
      return null;
    };
    P.forEach((v, i) => {
      if (v && near(v) == null) by.set(key(v), i);
    });
    const f = L.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      };
    P.forEach((v, i) => {
      if (!v) return;
      const j = near(v);
      if (j != null) f[find(i)] = find(j);
      const z = near(apply(T, v));
      if (z != null) f[find(i)] = find(z);
    });
    const order = L.map((_, i) => i).sort((a, b) => (P[a] ? abs(P[a][2]) : 1e9 + a) - (P[b] ? abs(P[b][2]) : 1e9 + b)),
      col = new Map();
    let c = 0;
    for (const i of order) {
      const g = find(i);
      if (!col.has(g)) col.set(g, c++ % n);
    }
    return L.map((_, i) => col.get(find(i)));
  }

  /* ---------- two more kinds of model ---------- */
  const fitted = V => {
    const r = max(...V.map(len));
    return V.map(v => times(v, 1 / r));
  };
  function tube(P, n, r) {
    // a pipe of radius r round a closed curve in space
    const m = P.length,
      un = v => times(v, 1 / (len(v) || 1)),
      T = P.map((_, i) => un(sub(P[(i + 1) % m], P[(i - 1 + m) % m])));
    let U = un(cross(T[0], abs(T[0][2]) < 0.8 ? [0, 0, 1] : [1, 0, 0]));
    const F = [U],
      C = [0];
    for (let i = 1; i <= m; i++) {
      const t = T[i % m];
      U = un(add(U, t, -e3(U, t)));
      F.push(U);
      C.push(C[i - 1] + len(sub(P[i % m], P[i - 1])));
    }
    const hol = Math.atan2(e3(F[m], cross(T[0], F[0])), e3(F[m], F[0])),
      V = [],
      Q = [];
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = (j * TAU) / n - (hol * C[i]) / C[m];
        V.push(add(add(P[i], F[i], r * cos(a)), cross(T[i], F[i]), r * sin(a)));
      }
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n),
          c = ((i + 1) % m) * n;
        Q.push([a, b, c + ((j + 1) % n), c + j]);
      }
    return { k: 2, V: fitted(V), F: Q };
  }
  function lathe(P, n) {
    const V = [],
      F = [];
    for (const [r, y] of P) for (let j = 0; j < n; j++) V.push([r * cos((j * TAU) / n), y, r * sin((j * TAU) / n)]);
    for (let i = 0; i + 1 < P.length; i++)
      for (let j = 0; j < n; j++) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n);
        F.push(P[0][1] > P[P.length - 1][1] ? [a, b, b + n, a + n] : [a, a + n, b + n, b]);
      }
    return { k: 2, V: fitted(V), F };
  } // a profile [radius, height] turned round an upright axis, open at both ends

  function blocks(rows, fine = 1, soft = 9) {
    // cubes side by side as drawn with # signs, their common skin split and smoothed
    const has = (x, y) => rows[y] && rows[y][x] == '#',
      id = new Map(),
      V = [],
      F = [],
      v = (x, y, z) => {
        const k = x + ',' + y + ',' + z;
        if (!id.has(k)) {
          id.set(k, V.length);
          V.push([x, y, z]);
        }
        return id.get(k);
      };
    rows.forEach((r, y) =>
      [...r].forEach((c, x) => {
        if (c != '#') return;
        F.push(
          [v(x, y, 1), v(x + 1, y, 1), v(x + 1, y + 1, 1), v(x, y + 1, 1)],
          [v(x, y, 0), v(x, y + 1, 0), v(x + 1, y + 1, 0), v(x + 1, y, 0)],
        );
        if (!has(x, y - 1)) F.push([v(x, y, 0), v(x + 1, y, 0), v(x + 1, y, 1), v(x, y, 1)]);
        if (!has(x, y + 1)) F.push([v(x, y + 1, 1), v(x + 1, y + 1, 1), v(x + 1, y + 1, 0), v(x, y + 1, 0)]);
        if (!has(x - 1, y)) F.push([v(x, y, 0), v(x, y, 1), v(x, y + 1, 1), v(x, y + 1, 0)]);
        if (!has(x + 1, y)) F.push([v(x + 1, y, 1), v(x + 1, y, 0), v(x + 1, y + 1, 0), v(x + 1, y + 1, 1)]);
      }),
    );
    let m = { k: 2, V, F };
    for (let i = 0; i < fine; i++) m = refine(m);
    const N = m.V.map(() => new Set());
    m.F.forEach(f =>
      f.forEach((a, i) => {
        const b = f[(i + 1) % f.length];
        N[a].add(b);
        N[b].add(a);
      }),
    );
    let P = m.V;
    for (let i = 0; i < soft; i++)
      for (const w of [0.6, -0.3])
        P = P.map((p, j) => {
          let q = [0, 0, 0];
          for (const n of N[j]) q = add(q, P[n]);
          return add(p, sub(times(q, 1 / N[j].size), p), w);
        });
    const c = times(
      P.reduce((a, p) => add(a, p), [0, 0, 0]),
      1 / P.length,
    );
    return { k: 2, V: fitted(P.map(p => sub(p, c))), F: m.F };
  }

  const S = {
    carry,
    shape,
    dot,
    far,
    tiling,
    torus,
    truncate,
    refine,
    obj,
    topo,
    weave,
    count,
    scatter,
    split,
    conformal,
    fillShape,
    glide,
    recentre,
    tint,
    tube,
    lathe,
    blocks,
    flatten,
    move,
    spin,
    mul,
    apply,
    one,
    tidy,
    mid,
    fix,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = S;
  else root.Surface = S;
})(typeof globalThis != 'undefined' ? globalThis : this);
