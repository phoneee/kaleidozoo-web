/* Where a pattern may lie: a page, a word, a figure, something drawn or cut out of a photo.
   All of them are one thing here: a function that says how far a point is from the edge (more than 0 inside),
   sampled on a grid.  From that come the outline, an outline moved inwards, borders, halves and patches. */
(function (root) {
  'use strict';
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, PI } = Math;
  const STEP = 1.5,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const areaOf = P => {
    let s = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    return s / 2;
  };
  const within = (P, x, y) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i],
        b = P[j];
      if (a[1] > y != b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };

  /* ---------- closed curves where a sampled field equals t; the field counts as lower outside the grid ---------- */
  function trace(F, w, h, t = 0, x0 = 0, y0 = 0, step = 1) {
    const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1e9 : F[j * w + i] - t),
      next = new Map(),
      W = w + 3;
    const H = (i, j) => ((j + 1) * W + i + 1) * 2,
      V = (i, j) => ((j + 1) * W + i + 1) * 2 + 1; // the crossing on the edge to the right of a sample, and on the one below it
    const part = (a, b) => (a < -1e8 ? 1 : b < -1e8 ? 0 : clamp(a / (a - b), 0, 1)),
      spot = k => {
        const v = k & 1,
          n = k >> 1,
          j = floor(n / W) - 1,
          i = (n % W) - 1;
        return v
          ? [x0 + clamp(i, 0, w - 1) * step, y0 + clamp(j + part(at(i, j), at(i, j + 1)), 0, h - 1) * step]
          : [x0 + clamp(i + part(at(i, j), at(i + 1, j)), 0, w - 1) * step, y0 + clamp(j, 0, h - 1) * step];
      };
    for (let j = -1; j < h; j++)
      for (let i = -1; i < w; i++) {
        const a = at(i, j),
          b = at(i + 1, j),
          c = at(i + 1, j + 1),
          d = at(i, j + 1),
          k = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
        if (!k || k == 15) continue;
        const T = H(i, j),
          R = V(i + 1, j),
          B = H(i, j + 1),
          L = V(i, j),
          go = (p, q) => next.set(p, q); // the inside lies on the right hand
        if (k == 1) go(B, L);
        else if (k == 2) go(R, B);
        else if (k == 3) go(R, L);
        else if (k == 4) go(T, R);
        else if (k == 6) go(T, B);
        else if (k == 7) go(T, L);
        else if (k == 8) go(L, T);
        else if (k == 9) go(B, T);
        else if (k == 11) go(R, T);
        else if (k == 12) go(L, R);
        else if (k == 13) go(B, R);
        else if (k == 14) go(L, B);
        else {
          // Match the bilinear field used by R.d. At a zero saddle the
          // positive regions meet at a point only, with no open passage.
          const m = k == 5 ? b * d > a * c : a * c > b * d;
          if (k == 5) {
            if (m) {
              go(T, L);
              go(B, R);
            } else {
              go(T, R);
              go(B, L);
            }
          } else if (m) {
            go(R, T);
            go(L, B);
          } else {
            go(L, T);
            go(R, B);
          }
        }
      }
    const out = [];
    while (next.size) {
      const s = next.keys().next().value;
      let k = s;
      const P = [];
      while (next.has(k)) {
        const n = next.get(k);
        next.delete(k);
        P.push(spot(k));
        k = n;
      }
      if (P.length > 2) out.push(P);
    }
    return out;
  }
  function thin(P, tol) {
    // fewer points, never further than tol from where they were
    const n = P.length;
    if (n < 5) return P;
    let a = 0,
      b = 0,
      d = -1;
    for (let i = 1; i < n; i++) {
      const q = hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]);
      if (q > d) {
        d = q;
        b = i;
      }
    }
    const keep = new Uint8Array(n);
    keep[a] = keep[b] = 1;
    const S = [
      [a, b],
      [b, n],
    ];
    while (S.length) {
      const [i, j] = S.pop(),
        p = P[i],
        q = P[j % n],
        l = hypot(q[0] - p[0], q[1] - p[1]) || 1;
      let m = -1,
        e = tol;
      for (let k = i + 1; k < j; k++) {
        const v = abs((P[k][0] - p[0]) * (q[1] - p[1]) - (P[k][1] - p[1]) * (q[0] - p[0])) / l;
        if (v > e) {
          e = v;
          m = k;
        }
      }
      if (m > 0) {
        keep[m] = 1;
        S.push([i, m], [m, j]);
      }
    }
    return P.filter((_, i) => keep[i]);
  }
  const ease = (P, n = 1) => {
    for (; n > 0; n--)
      P = P.map((p, i) => {
        const a = P[(i + P.length - 1) % P.length],
          b = P[(i + 1) % P.length];
        return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
      });
    return P;
  };

  /* ---------- distance to the edge of a mask (Felzenszwalb and Huttenlocher), a little finer than its squares ---------- */
  function far(on, w, h) {
    const INF = 1e12,
      D = new Float64Array(w * h),
      n = max(w, h),
      f = new Float64Array(n),
      v = new Int32Array(n),
      z = new Float64Array(n + 1);
    for (let i = 0; i < D.length; i++) D[i] = on[i] ? INF : 0;
    const line = (m, get, set) => {
      let k = 0;
      for (let q = 0; q < m; q++) f[q] = get(q);
      v[0] = 0;
      z[0] = -INF;
      z[1] = INF;
      for (let q = 1; q < m; q++) {
        let s;
        do {
          const r = v[k];
          s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
        } while (s <= z[k] && --k > -1);
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < m; q++) {
        while (z[k + 1] < q) k++;
        set(q, (q - v[k]) ** 2 + f[v[k]]);
      }
    };
    const out = new Float64Array(n);
    for (let x = 0; x < w; x++) {
      line(
        h,
        q => D[q * w + x],
        (q, r) => (out[q] = r),
      );
      for (let q = 0; q < h; q++) D[q * w + x] = out[q];
    }
    for (let y = 0; y < h; y++) {
      line(
        w,
        q => D[y * w + q],
        (q, r) => (out[q] = r),
      );
      for (let q = 0; q < w; q++) D[y * w + q] = out[q];
    }
    return D;
  }

  /* ---------- a region: { page, box, w, h, D (samples), d(x, y), rings } ---------- */
  const boxOf = L => {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const P of L)
      for (const p of P) {
        if (p[0] < b[0]) b[0] = p[0];
        if (p[1] < b[1]) b[1] = p[1];
        if (p[0] > b[2]) b[2] = p[0];
        if (p[1] > b[3]) b[3] = p[1];
      }
    return b;
  };
  function sampled(D, w, h, x0, y0, page) {
    const R = { page: !!page, D, w, h, x0, y0, step: STEP };
    R.d = (x, y) => {
      const u = (x - x0) / STEP,
        v = (y - y0) / STEP,
        i = floor(u),
        j = floor(v);
      if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -99;
      const a = u - i,
        b = v - j,
        k = j * w + i;
      return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + w] * (1 - a) + D[k + w + 1] * a) * b;
    };
    R.at = t =>
      trace(D, w, h, t, x0, y0, STEP)
        .filter(P => abs(areaOf(P)) > 40)
        .map(P => thin(ease(P), 0.22));
    let rings = null;
    Object.defineProperty(R, 'rings', {
      get: () =>
        rings ||
        (rings = page
          ? [
              [
                [-page[0], -page[1]],
                [page[0], -page[1]],
                [page[0], page[1]],
                [-page[0], page[1]],
              ],
            ]
          : R.at(0)),
    });
    let box = null;
    Object.defineProperty(R, 'box', { get: () => box || (box = R.rings.length ? boxOf(R.rings) : [-1, -1, 1, 1]) });
    return R;
  }
  function page(a = 300, b = 300) {
    // a sheet, a wide and b high from its middle
    const w = ceil((2 * a) / STEP) + 5,
      h = ceil((2 * b) / STEP) + 5,
      x0 = (-(w - 1) / 2) * STEP,
      y0 = (-(h - 1) / 2) * STEP,
      D = new Float32Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) D[j * w + i] = min(a - abs(x0 + i * STEP), b - abs(y0 + j * STEP));
    return sampled(D, w, h, x0, y0, [a, b]);
  }
  function mask(A, w, h) {
    // A: how much of each square is covered, 0 to 255; one square is STEP wide and the middle of the grid is the middle of the page
    const on = new Uint8Array(w * h),
      off = new Uint8Array(w * h);
    for (let i = 0; i < on.length; i++) {
      on[i] = A[i] > 127 ? 1 : 0;
      off[i] = 1 - on[i];
    }
    const I = far(on, w, h),
      O = far(off, w, h),
      D = new Float32Array(w * h);
    for (let i = 0; i < D.length; i++) {
      const e = (A[i] - 127.5) / 255;
      D[i] =
        STEP *
        (on[i]
          ? I[i] <= 2
            ? min(max(0.02, e), 1)
            : sqrt(I[i]) - 0.5
          : O[i] <= 2
            ? max(min(-0.02, e), -1)
            : 0.5 - sqrt(O[i]));
    }
    return sampled(D, w, h, (-(w - 1) / 2) * STEP, (-(h - 1) / 2) * STEP);
  }
  const also = (R, f) => {
    const D = new Float32Array(R.D.length);
    for (let j = 0, k = 0; j < R.h; j++)
      for (let i = 0; i < R.w; i++, k++) D[k] = min(R.D[k], f(R.x0 + i * STEP, R.y0 + j * STEP, R.D[k]));
    return sampled(D, R.w, R.h, R.x0, R.y0);
  }; // what lies in R and in another field too
  const share = {
    // ways for two patterns to share a region: [the first one's part, the second one's]
    border: (R, t) => {
      const m = depth(R),
        z = min(m * 0.8, m * (0.12 + 0.7 * t));
      return [also(R, (x, y, d) => d - z), also(R, (x, y, d) => z - d)];
    },
    halves: (R, t, turn = 0) => {
      const b = R.box,
        c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        a = (turn * PI) / 180,
        w = b[2] - b[0],
        h = b[3] - b[1],
        // A short axis can be much smaller than the diagonal on banners.
        span = w * abs(cos(a)) + h * abs(sin(a)),
        s = (t - 0.5) * 0.9 * min(hypot(w, h) * 0.7, span),
        f = (x, y) => (x - c[0]) * cos(a) + (y - c[1]) * sin(a) - s;
      return [also(R, (x, y) => -f(x, y)), also(R, f)];
    },
    patches: (R, t, turn = 0) => {
      const n = 220 - 150 * t,
        a = (turn * PI) / 180,
        e = v => {
          const q = (((v / n) % 1) + 1) % 1;
          return [floor(v / n), n * min(q, 1 - q)];
        },
        f = (x, y) => {
          const u = e(x * cos(a) + y * sin(a)),
            v = e(y * cos(a) - x * sin(a));
          return ((u[0] + v[0]) % 2 ? -1 : 1) * min(u[1], v[1]);
        };
      return [also(R, f), also(R, (x, y) => -f(x, y))];
    },
  };
  function depth(R) {
    let m = 0;
    for (const v of R.D) if (v > m) m = v;
    return m;
  }
  const parts = R => {
    const L = R.rings.map(P => ({ P, a: areaOf(P) })),
      big = L.reduce((a, b) => (abs(b.a) > abs(a.a) ? b : a), L[0]),
      s = big ? Math.sign(big.a) : 1,
      out = L.filter(q => Math.sign(q.a) == s)
        .sort((a, b) => abs(a.a) - abs(b.a))
        .map(q => ({ P: q.P, area: abs(q.a), holes: [] }));
    for (const q of L)
      if (Math.sign(q.a) != s) {
        const o = out.find(o => within(o.P, ...q.P[0]));
        if (o) o.holes.push(q.P);
      }
    return out.reverse();
  }; // every separate piece with its holes
  const girth = R => {
    if (R.girth) return R.girth;
    let a = 0,
      l = 0;
    for (const P of R.rings) {
      a += areaOf(P);
      for (let i = 0; i < P.length; i++) {
        const p = P[i],
          q = P[(i + 1) % P.length];
        l += hypot(q[0] - p[0], q[1] - p[1]);
      }
    }
    return (R.girth = l ? (2 * abs(a)) / l : 1);
  }; // half as wide as the region is on the whole
  const O = {
    girth,
    STEP,
    trace,
    thin,
    ease,
    far,
    page,
    mask,
    also,
    share,
    depth,
    parts,
    areaOf,
    within,
    boxOf,
    sampled,
    clamp,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Region = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
