/* From a photo to a repeat: slide the picture over itself, see where it fits best, take the two shortest steps, lay all cells over one another,
   and try every turn and mirror that such a cell allows.
   find(image) -> { a, b (steps, the longer one is 1), n, px (n x n colours, three hex digits each), group, fit, scores, at } or { why } */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region,
    CO = node ? require('../studio/colour.js') : root.Colour;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, PI, cbrt } = Math,
    mod = (a, n) => ((a % n) + n) % n,
    NN = 64;

  function fft(R, I, n, st, off, inv) {
    // in place, one row of n numbers st apart
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        const p = off + i * st,
          q = off + j * st;
        let t = R[p];
        R[p] = R[q];
        R[q] = t;
        t = I[p];
        I[p] = I[q];
        I[q] = t;
      }
    }
    for (let l = 2; l <= n; l <<= 1) {
      const g = ((inv ? 2 : -2) * PI) / l,
        h = l >> 1;
      for (let k = 0; k < h; k++) {
        const c = cos(g * k),
          s = sin(g * k);
        for (let i = k; i < n; i += l) {
          const p = off + i * st,
            q = p + h * st,
            x = R[q] * c - I[q] * s,
            y = R[q] * s + I[q] * c;
          R[q] = R[p] - x;
          I[q] = I[p] - y;
          R[p] += x;
          I[p] += y;
        }
      }
    }
  }
  const fft2 = (R, I, n, inv) => {
    for (let y = 0; y < n; y++) fft(R, I, n, 1, y * n, inv);
    for (let x = 0; x < n; x++) fft(R, I, n, n, x, inv);
    if (inv)
      for (let i = 0; i < n * n; i++) {
        R[i] /= n * n;
        I[i] /= n * n;
      }
  };
  function lights(im) {
    // three channels in which equal steps look equal, without the slow change of light across a photo
    const { data: d, width: w, height: h } = im,
      L = [0, 1, 2].map(() => new Float32Array(w * h)),
      lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (let i = 0; i < w * h; i++) {
      const q = CO.fromRgb(d[4 * i], d[4 * i + 1], d[4 * i + 2]);
      for (let k = 0; k < 3; k++) L[k][i] = q[k];
    }
    const r = max(8, round(min(w, h) * 0.22));
    for (const F of L) {
      const S = new Float64Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) {
        let s = 0;
        for (let x = 0; x < w; x++) {
          s += F[y * w + x];
          S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + s;
        }
      }
      const C = Float32Array.from(F);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const x0 = max(0, x - r),
            x1 = min(w, x + r + 1),
            y0 = max(0, y - r),
            y1 = min(h, y + r + 1);
          F[y * w + x] =
            C[y * w + x] -
            (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) /
              ((x1 - x0) * (y1 - y0));
        }
    }
    return L;
  }
  function selfmatch(L, w, h) {
    // how well the picture fits itself after every slide
    let n = 1;
    while (n < 2 * max(w, h)) n <<= 1;
    const A = new Float64Array(n * n);
    for (const F of L) {
      const R = new Float64Array(n * n),
        I = new Float64Array(n * n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) R[y * n + x] = F[y * w + x];
      fft2(R, I, n);
      for (let i = 0; i < n * n; i++) A[i] += R[i] * R[i] + I[i] * I[i];
    }
    const Z = new Float64Array(n * n);
    fft2(A, Z, n, true);
    const v0 = A[0] / (w * h) || 1;
    return {
      at: (x, y) => {
        x = round(x);
        y = round(y);
        const o = (w - abs(x)) * (h - abs(y));
        return o < w * h * 0.12 ? -1 : A[mod(y, n) * n + mod(x, n)] / o / v0;
      },
    };
  }
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0],
    len = a => hypot(a[0], a[1]),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  function reduce(a, b) {
    for (let i = 0; i < 40; i++) {
      if (len(a) > len(b)) [a, b] = [b, a];
      const k = round(dot(a, b) / dot(a, a));
      if (!k) break;
      b = [b[0] - k * a[0], b[1] - k * a[1]];
    }
    if (cross(a, b) < 0) b = [-b[0], -b[1]];
    return [a, b];
  }
  function lattices(M, w, h) {
    // the two shortest steps after which the picture fits, best guess first
    const mx = floor(w * 0.62),
      my = floor(h * 0.62),
      P = [];
    let r0 = 3;
    for (let r = 2; r < min(mx, my); r++) {
      let m = -1;
      for (let i = 0; i < 24; i++) m = max(m, M.at(r * cos((i * PI) / 12), r * sin((i * PI) / 12)));
      if (m < 0.42) {
        r0 = r;
        break;
      }
      r0 = r;
    }
    for (let y = 0; y <= my; y++)
      for (let x = -mx; x <= mx; x++) {
        if ((!y && x <= 0) || hypot(x, y) < max(5, r0)) continue;
        const v = M.at(x, y);
        if (v < 0.12) continue;
        let top = true;
        for (let j = -2; j <= 2 && top; j++)
          for (let i = -2; i <= 2; i++)
            if ((i || j) && M.at(x + i, y + j) > v) {
              top = false;
              break;
            }
        if (!top) continue;
        const q = (a, b, c) => {
          const d = a - 2 * b + c;
          return d < 0 ? min(0.5, max(-0.5, (0.5 * (a - c)) / d)) : 0;
        };
        P.push({ p: [x + q(M.at(x - 1, y), v, M.at(x + 1, y)), y + q(M.at(x, y - 1), v, M.at(x, y + 1))], v });
      }
    if (P.length < 2) return [];
    const best = max(...P.map(p => p.v)),
      out = [];
    P.sort((a, b) => len(a.p) - len(b.p));
    const judge = (a, b) => {
      let s = 0,
        n = 0;
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j <= 4; j++) {
          if (!j && i <= 0) continue;
          const x = i * a[0] + j * b[0],
            y = i * a[1] + j * b[1];
          if (abs(x) > mx || abs(y) > my) continue;
          let v = -1;
          for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) v = max(v, M.at(x + e, y + f));
          s += v;
          n++;
        }
      return n > 1 ? s / n : n ? s : -1;
    };
    for (const cut of [0.86, 0.72, 0.93, 0.6]) {
      const L = P.filter(p => p.v >= best * cut).slice(0, 60);
      let a = null,
        b = null;
      for (const p of L)
        if (!a) a = p.p;
        else if (abs(cross(a, p.p)) > 0.22 * len(a) * len(p.p)) {
          b = p.p;
          break;
        }
      if (!b) continue;
      [a, b] = reduce(a, b);
      for (let r = 0; r < 3; r++) {
        let aa = 0,
          ab = 0,
          bb = 0;
        const X = [0, 0],
          Y = [0, 0],
          D = cross(a, b);
        for (const { p, v } of P) {
          const i = cross(p, b) / D,
            j = cross(a, p) / D,
            I = round(i),
            J = round(j);
          if ((!I && !J) || abs(i - I) + abs(j - J) > 0.14 || v < best * 0.5) continue;
          aa += v * I * I;
          ab += v * I * J;
          bb += v * J * J;
          for (const k of [0, 1]) {
            X[k] += v * I * p[k];
            Y[k] += v * J * p[k];
          }
        }
        const d = aa * bb - ab * ab;
        if (abs(d) < 1e-6) break;
        a = [0, 1].map(k => (bb * X[k] - ab * Y[k]) / d);
        b = [0, 1].map(k => (aa * Y[k] - ab * X[k]) / d);
      }
      [a, b] = reduce(a, b);
      if (!(abs(cross(a, b)) > 20)) continue;
      const s = judge(a, b);
      if (out.every(o => abs(cross(o.a, o.b) / cross(a, b) - 1) > 0.06)) out.push({ a, b, s });
    }
    const top = max(...out.map(o => o.s));
    return out.sort((p, q) => (q.s >= top * 0.9) - (p.s >= top * 0.9) || abs(cross(p.a, p.b)) - abs(cross(q.a, q.b)));
  }
  function average(im, a, b) {
    // all cells laid over one another
    const { data: d, width: w, height: h } = im,
      S = [0, 1, 2].map(() => new Float64Array(NN * NN)),
      C = new Float64Array(NN * NN),
      D = cross(a, b),
      Q = [0, 1, 2].map(() => new Float64Array(w * h));
    let mean = [0, 0, 0];
    for (let i = 0; i < w * h; i++) {
      const q = CO.fromRgb(d[4 * i], d[4 * i + 1], d[4 * i + 2]);
      for (let k = 0; k < 3; k++) {
        Q[k][i] = q[k];
        mean[k] += q[k] / (w * h);
      }
    }
    const each = f => {
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const u = mod((x * b[1] - y * b[0]) / D, 1) * NN,
            v = mod((a[0] * y - a[1] * x) / D, 1) * NN;
          f(y * w + x, u, v);
        }
    };
    each((i, u, v) => {
      const p = floor(u),
        q = floor(v),
        s = u - p,
        t = v - q;
      for (const [e, f, g] of [
        [0, 0, (1 - s) * (1 - t)],
        [1, 0, s * (1 - t)],
        [0, 1, (1 - s) * t],
        [1, 1, s * t],
      ]) {
        const k = mod(q + f, NN) * NN + mod(p + e, NN);
        C[k] += g;
        for (let c = 0; c < 3; c++) S[c][k] += g * Q[c][i];
      }
    });
    for (let r = 0; r < 60 && C.some(v => v < 1e-3); r++)
      for (let i = 0; i < NN * NN; i++)
        if (C[i] < 1e-3) {
          const x = i % NN,
            y = floor(i / NN);
          for (const [e, f] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const k = mod(y + f, NN) * NN + mod(x + e, NN);
            if (C[k] >= 1e-3) {
              C[i] = 1e-3;
              for (let c = 0; c < 3; c++) S[c][i] = (S[c][k] / C[k]) * 1e-3;
              break;
            }
          }
        }
    for (let c = 0; c < 3; c++) for (let i = 0; i < NN * NN; i++) S[c][i] /= C[i] || 1;
    let res = 0,
      all = 0;
    each((i, u, v) => {
      const k = (floor(v) % NN) * NN + (floor(u) % NN);
      for (let c = 0; c < 3; c++) {
        res += (Q[c][i] - S[c][k]) ** 2;
        all += (Q[c][i] - mean[c]) ** 2;
      }
    });
    return { S, fit: max(0, 1 - res / (all || 1)) };
  }
  function symmetries(S, a, b) {
    // every turn and mirror that keeps the net, and how well the cell fits itself after it
    const g = [dot(a, a), dot(a, b), dot(b, b)],
      A = abs(cross(a, b)),
      Z = S.map(F => {
        const m = F.reduce((s, v) => s + v, 0) / F.length;
        return F.map(v => v - m);
      }),
      power = Z.reduce((s, F) => s + F.reduce((t, v) => t + v * v, 0), 0) || 1,
      T = Z.map(F => {
        const R = Float64Array.from(F),
          I = new Float64Array(NN * NN);
        fft2(R, I, NN);
        return [R, I];
      }),
      out = [];
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++)
        for (let r = -1; r <= 1; r++)
          for (let s = -1; s <= 1; s++) {
            const det = p * s - q * r;
            if (abs(det) != 1 || (p == 1 && s == 1 && !q && !r)) continue;
            const x = [p * a[0] + r * b[0], p * a[1] + r * b[1]],
              y = [q * a[0] + s * b[0], q * a[1] + s * b[1]];
            if (
              abs(dot(x, x) - g[0]) > 0.11 * g[0] ||
              abs(dot(y, y) - g[2]) > 0.11 * g[2] ||
              abs(dot(x, y) - g[1]) > 0.1 * sqrt(g[0] * g[2])
            )
              continue;
            if (det > 0 && abs(p + s) == 2 && p + s == 2) continue;
            const R = new Float64Array(NN * NN),
              I = new Float64Array(NN * NN);
            Z.forEach((F, c) => {
              const U = new Float64Array(NN * NN),
                V = new Float64Array(NN * NN);
              for (let j = 0; j < NN; j++)
                for (let i = 0; i < NN; i++) U[j * NN + i] = F[mod(r * i + s * j, NN) * NN + mod(p * i + q * j, NN)];
              fft2(U, V, NN);
              const [X, Y] = T[c];
              for (let i = 0; i < NN * NN; i++) {
                R[i] += X[i] * U[i] + Y[i] * V[i];
                I[i] += Y[i] * U[i] - X[i] * V[i];
              }
            });
            fft2(R, I, NN, true);
            let k = 0;
            for (let i = 1; i < NN * NN; i++) if (R[i] > R[k]) k = i;
            const peaks = [];
            for (let i = 0; i < NN * NN; i++)
              if (R[i] > R[k] - 0.06 * power) peaks.push([i % NN, floor(i / NN), R[i] / power]);
            out.push({ m: [p, q, r, s], det, tr: p + s, v: R[k] / power, t: [k % NN, floor(k / NN)], peaks });
          }
    return out; // f(x) is close to f(m (x - t))
  }
  function name(L, least = 0.74) {
    // the group that those turns and mirrors make
    const ok = L.filter(q => q.v >= least),
      order = { '-2': 2, '-1': 3, 0: 4, 1: 6 },
      n = max(1, ...ok.filter(q => q.det > 0).map(q => order[q.tr])),
      M = ok.filter(q => q.det < 0),
      centred = q => mod(q.m[0] - 1, 2) || mod(q.m[1], 2) || mod(q.m[2], 2) || mod(q.m[3] - 1, 2),
      plain = q => {
        if (centred(q)) return true;
        const [p, z, r, s] = q.m,
          near = v => abs(mod(v / NN + 0.5, 1) - 0.5) < 0.09;
        return q.peaks
          .filter(k => k[2] > q.v - 0.03)
          .some(
            ([x, y]) =>
              near(x + p * x + z * y) &&
              near(y + r * x + s * y) &&
              (() => {
                const gx = (x + p * x + z * y) / NN,
                  gy = (y + r * x + s * y) / NN;
                const X = round(gx),
                  Y = round(gy);
                for (let i = -2; i <= 2; i++)
                  for (let j = -2; j <= 2; j++) if ((1 + p) * i + z * j == X && r * i + (1 + s) * j == Y) return true;
                return false;
              })(),
          );
      };
    if (n == 6) return M.length >= 3 ? 'p6m' : 'p6';
    if (n == 4) {
      if (!M.length) return 'p4';
      const ax = M.filter(q => !centred(q));
      return ax.length ? (ax.some(plain) ? 'p4m' : 'p4g') : 'p4m';
    }
    if (n == 3) {
      if (M.length < 2) return 'p3';
      const swap = M.reduce((a, b) => (a.v > b.v ? a : b)),
        [p, q, r, s] = swap.m;
      const E = [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
        [2, 1],
        [1, 2],
      ].filter(([x, y]) => p * x + q * y == x && r * x + s * y == y);
      return E.some(([x, y]) => abs(x) + abs(y) == 1 || (L.hex > 0 ? x == 1 && y == -1 : x == 1 && y == 1))
        ? 'p31m'
        : 'p3m1';
    }
    if (n == 2) {
      if (!M.length) return 'p2';
      if (M.some(centred)) return 'cmm';
      const k = M.filter(plain).length;
      return M.length < 2 ? (k ? 'pmm' : 'pgg') : k > 1 ? 'pmm' : k ? 'pmg' : 'pgg';
    }
    if (!M.length) return 'p1';
    const q = M.reduce((a, b) => (a.v > b.v ? a : b));
    return centred(q) ? 'cm' : plain(q) ? 'pm' : 'pg';
  }
  function mend(S, L, least) {
    const ok = L.filter(q => q.v >= least);
    for (let r = 0; r < 4; r++)
      for (const q of ok) {
        const [p, z, c, s] = q.m;
        S = S.map(F => {
          const O = new Float64Array(NN * NN);
          for (let j = 0; j < NN; j++)
            for (let i = 0; i < NN; i++) {
              const x = i - q.t[0],
                y = j - q.t[1];
              O[j * NN + i] = 0.5 * F[j * NN + i] + 0.5 * F[mod(c * x + s * y, NN) * NN + mod(p * x + z * y, NN)];
            }
          return O;
        });
      }
    return S;
  } // what is almost even is made even
  const rgbOf = (L, a, b) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3,
      f = v => max(0, min(255, 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
    return [
      f(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      f(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      f(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
  };
  function find(im, nth = 0) {
    // im: { data, width, height }, about 260 pixels on its longer side
    const { width: w, height: h } = im,
      L = lights(im);
    if (L[0].reduce((s, v) => s + abs(v), 0) / L[0].length < 0.004)
      return { why: 'This picture has no pattern that stands out. Choose one with more contrast.' };
    const M = selfmatch(L, w, h),
      all = lattices(M, w, h);
    if (!all.length || all[0].s < 0.16)
      return {
        why: 'No repeat was found. Choose a photo taken straight on, with at least two or three repeats in it.',
      };
    let { a, b, s } = all[nth % all.length];
    const { S, fit } = average(im, a, b),
      Y = symmetries(S, a, b);
    Y.hex = dot(a, b);
    const group = name(Y),
      done = mend(S, Y, 0.74),
      k = 1 / len(b);
    let px = '';
    for (let i = 0; i < NN * NN; i++)
      px += rgbOf(done[0][i], done[1][i], done[2][i])
        .map(v => round(v / 17).toString(16))
        .join('');
    return {
      a: a.map(v => +(v * k).toFixed(5)),
      b: b.map(v => +(v * k).toFixed(5)),
      n: NN,
      px,
      group,
      fit,
      choices: all.length,
      scores: Y.map(q => ({ ...q, peaks: 0 })),
      net: { a, b },
      match: s,
    };
  }
  function clean(u) {
    if (!u || !Array.isArray(u.a) || !Array.isArray(u.b) || typeof u.px != 'string' || !/^[0-9a-f]{12288}$/.test(u.px))
      return null;
    const v = p => p.slice(0, 2).map(Number);
    const a = v(u.a),
      b = v(u.b);
    if (![...a, ...b].every(x => Number.isFinite(x) && abs(x) < 9) || abs(cross(a, b)) < 0.02) return null;
    return {
      a,
      b,
      n: NN,
      px: u.px,
      group: /^[pc][0-9mg]{1,4}$|^cmm?$/.test(u.group) ? u.group : '',
      fit: max(0, min(1, +u.fit || 0)),
    };
  }

  /* ---------- from the cell to figures ---------- */
  const kept = new Map();
  function inks(u, k) {
    // the k colours of a cell, the commonest first; the blurred rims between two colours have no say in it
    const id = u.px + k;
    if (kept.has(id)) return kept.get(id);
    const n = NN * NN,
      P = Array.from({ length: n }, (_, i) => CO.fromRgb(...[0, 1, 2].map(c => parseInt(u.px[3 * i + c], 16) * 17))),
      far = (p, q) => (p[0] - q[0]) ** 2 + 2.2 * (p[1] - q[1]) ** 2 + 2.2 * (p[2] - q[2]) ** 2,
      by = (i, e, f) => mod(floor(i / NN) + f, NN) * NN + mod((i % NN) + e, NN),
      slope = P.map((p, i) =>
        max(
          ...[
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].map(([e, f]) => sqrt(far(p, P[by(i, e, f)]))),
        ),
      ),
      cut = max(0.02, slope.slice().sort((a, b) => a - b)[floor(n * 0.4)]);
    const flat = P.map(
        (_, i) =>
          slope[i] <= cut ||
          (slope[i] < 0.1 && [-1, 0, 1].every(e => [-1, 0, 1].every(f => slope[by(i, e, f)] >= slope[i]))),
      ),
      Q = P.map((_, i) => i).filter(i => flat[i]),
      C = [];
    {
      const H = new Map();
      for (const i of Q) {
        const h = P[i].map(v => round(v * 14)).join();
        H.set(h, [(H.get(h) || [0])[0] + 1, i]);
      }
      C.push(P[[...H.values()].sort((a, b) => b[0] - a[0])[0][1]]);
    }
    while (C.length < k) {
      let b = Q[0],
        d = -1;
      for (const i of Q) {
        const e = min(...C.map(c => far(P[i], c))) * (1 - min(0.8, slope[i] * 6));
        if (e > d) {
          d = e;
          b = i;
        }
      }
      C.push(P[b]);
    }
    const nearest = p => {
        let b = 0;
        for (let c = 1; c < k; c++) if (far(p, C[c]) < far(p, C[b])) b = c;
        return b;
      },
      A = new Int8Array(n).fill(-1);
    for (let r = 0; r < 14; r++) {
      for (const i of Q) A[i] = nearest(P[i]);
      for (let c = 0; c < k; c++) {
        const m = [0, 0, 0];
        let t = 0;
        for (const i of Q)
          if (A[i] == c) {
            t++;
            for (const z of [0, 1, 2]) m[z] += P[i][z];
          }
        if (t) C[c] = m.map(v => v / t);
      }
    }
    for (let r = 0; r < 40 && A.includes(-1); r++) {
      const B = A.slice();
      for (let i = 0; i < n; i++)
        if (A[i] < 0) {
          let b = -1;
          for (const [e, f] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [-1, -1],
            [1, -1],
            [-1, 1],
          ]) {
            const c = A[by(i, e, f)];
            if (c >= 0 && (b < 0 || far(P[i], C[c]) < far(P[i], C[b]))) b = c;
          }
          if (b >= 0) B[i] = b;
        }
      A.set(B);
    } // a rim goes to the neighbour whose colour is nearer
    const N = C.map((_, c) => A.reduce((s, v) => s + (v == c), 0)),
      O = C.map((_, c) => c).sort((x, y) => N[y] - N[x]),
      at = [];
    O.forEach((c, i) => (at[c] = i));
    const r = {
      A: Uint8Array.from(A, v => at[max(0, v)]),
      cols: O.map(
        c =>
          '#' +
          rgbOf(...C[c])
            .map(v => round(v).toString(16).padStart(2, '0'))
            .join(''),
      ),
      share: O.map(c => N[c] / n),
    };
    kept.set(id, r);
    if (kept.size > 12) kept.delete(kept.keys().next().value);
    return r;
  }
  function many(u) {
    for (let k = 6; k > 2; k--) {
      const { cols, share } = inks(u, k);
      if (share.every(v => v > 0.018) && cols.every((c, i) => cols.every((d, j) => i >= j || CO.apart(c, d) > 0.13)))
        return k;
    }
    return 2;
  } // how many colours it really has
  function draw(u, s, k) {
    // each colour lies on the ones before it, so that nothing shows between them
    const { A } = inks(u, k),
      e = 5,
      m = NN + 2 * e,
      out = [],
      F = new Float32Array(m * m),
      T = new Float32Array(m * m);
    for (let c = 1; c < k; c++) {
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) F[j * m + i] = A[mod(j - e, NN) * NN + mod(i - e, NN)] >= c ? 1 : 0;
      for (let r = 0; r < 2; r++) {
        T.set(F);
        for (let j = 1; j < m - 1; j++)
          for (let i = 1; i < m - 1; i++) {
            const q = j * m + i;
            F[q] =
              (4 * T[q] +
                2 * (T[q - 1] + T[q + 1] + T[q - m] + T[q + m]) +
                T[q - m - 1] +
                T[q - m + 1] +
                T[q + m - 1] +
                T[q + m + 1]) /
              16;
          }
      }
      const P = G.trace(F, m, m, 0.5)
        .filter(p => abs(G.areaOf(p)) > 1.5)
        .map(p =>
          G.thin(G.ease(p, 1), 0.12).map(([x, y]) => {
            const U = ((x - e) / NN) * s,
              V = ((y - e) / NN) * s;
            return [U * u.a[0] + V * u.b[0], U * u.a[1] + V * u.b[1]];
          }),
        );
      if (P.length) out.push({ P, c });
    }
    return out;
  }
  const O = { mend, many, find, clean, draw, inks, name, symmetries, average, lattices, fft2, NN };
  if (node) module.exports = O;
  else root.Finder = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
