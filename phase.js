/* A hidden surface drawn with nothing but lines.
   For every row a phase u(x) is found with u(c + s/2) - u(c - s/2) = 1, where s is how far apart the two eyes see the point c.
   Any drawing that repeats once when u grows by 1 then stands in depth, so it may be made of smooth lines instead of dots.
   Adapted from stereo.js, patterns.js and contours.js in arthaxllc/stringscope, Copyright (c) 2026 Dan Browder, Art Hax LLC, MIT licence (see THIRD_PARTY.md).
   Changed here: our own distance for the eyes, lines are chained into long strokes, and nothing is kept between pictures. */
(function (root) {
  'use strict';
  const { min, max, abs, floor, ceil, round, sin, sqrt, hypot, PI } = Math,
    TAU = 2 * PI,
    mod = (a, n) => ((a % n) + n) % n,
    dice = a => () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

  /* ---------- the phase ---------- */
  const at = (row, base, w, x) => {
    if (x <= 0) return row[base];
    if (x >= w - 1) return row[base + w - 1];
    const i = x | 0,
      f = x - i;
    return row[base + i] * (1 - f) + row[base + i + 1] * f;
  };
  function phase(Z, w, h, sep) {
    // Z: depth 0..1, w by h; sep(depth): distance in places. It starts in the middle and grows to both sides
    const u = new Float32Array(w * h),
      far = sep(0),
      x0 = max(0, min(w - 1, floor(w / 2 - far / 2)));
    for (let y = 0; y < h; y++) {
      const b = y * w;
      for (const way of [1, -1])
        for (let x = way > 0 ? x0 : x0 - 1; way > 0 ? x < w : x >= 0; x += way) {
          let s = sep(Z[b + x]);
          for (let k = 0; k < 3; k++) s = sep(at(Z, b, w, x - (way * s) / 2));
          const l = x - way * s;
          u[b + x] = (way > 0 ? l >= x0 : l <= w - 1) ? at(u, b, w, l) + way : (x - x0) / far;
        }
    }
    return { u, far };
  }
  function cliffs(u, w, h, near, far) {
    // where the surface breaks off a line must break off too, or it would draw the outline that should stay hidden
    const M = new Uint8Array(w * h),
      hi = max(6 / near, 0.3),
      lo = -max(1.5 / far, 0.06);
    for (let y = 0; y < h - 1; y++)
      for (let x = 0; x < w - 1; x++) {
        const i = y * w + x,
          a = u[i + 1] - u[i],
          b = u[i + w + 1] - u[i + w];
        if (a > hi || a < lo || b > hi || b < lo || max(abs(u[i + w] - u[i]), abs(u[i + w + 1] - u[i + 1])) > 0.1)
          M[i] = 1;
      }
    return M;
  }

  /* ---------- the drawings: fields whose whole numbers are lines ---------- */
  const waves = (r, L) =>
      L.map(([a, ku, kv]) => ({ a: a * (0.45 + 0.55 * r()), ku, kv: (r() * 2 - 1) * kv, p: r() * TAU })),
    sum = (L, u, v) => {
      let s = 0;
      for (const t of L) s += t.a * sin(TAU * t.ku * u + t.kv * v + t.p);
      return s;
    },
    tame = (L, most, k) => {
      // keep the slope small enough that no line folds back on itself
      const s = L.reduce((s, t) => s + abs(k == 'ku' ? TAU * t.ku : t.kv) * t.a, 0);
      if (s > most) for (const t of L) if (t[k]) t.a *= most / s;
      return L;
    },
    pens = (r, n, first = 0, a = 0.6, b = 1.7) => {
      const L = Array.from({ length: n }, (_, k) => ({ c: k + first, w: a + (b - a) * r() }));
      L[floor(r() * n)].w = b * 1.25; // one strong line in every repeat gives the eyes something to hold
      return L;
    };
  function strings(r, d, first = 0) {
    const M = max(3, round(7 * d)),
      a = tame(
        waves(r, [
          [M * 0.06, 1, 2.2],
          [M * 0.035, 2, 3.5],
          [M * 0.03, 3, 1.5],
        ]),
        0.6 * M,
        'ku',
      ),
      b = waves(r, [
        [M * 0.32, 0, 1.4],
        [M * 0.07, 0, 4],
      ]);
    return { f: (u, v) => M * u + sum(a, u, v) + sum(b, u, v), n: M, pens: pens(r, M, first) };
  }
  function level(r, d, per, amp, first = 0) {
    const N = max(2, round(per * d)),
      a = tame(
        waves(r, [
          [N * amp, 1, 0.8],
          [N * amp * 0.6, 2, 1.6],
          [N * amp * 0.3, 3, 2.5],
        ]),
        0.65 * N,
        'kv',
      );
    return { f: (u, v) => N * v + sum(a, u, v), n: 4, pens: pens(r, 4, first, 0.5, 1.3) };
  }
  const honey = (a, b) => {
    const h = sqrt(3) / 2,
      one = (x, y) => hypot(x - round(x), y - 2 * h * round(y / (2 * h)));
    return min(one(a, b), one(a - 0.5, b - h));
  };
  const DRAW = {
    strings: (r, d) => [strings(r, d)],
    weave: (r, d) => [strings(r, d * 0.75), level(r, d, 2.5, 0.18, 1)],
    ripples: (r, d) => [level(r, d, 5, 0.32)],
    topo(r, d) {
      const L = waves(r, [
          [1, 1, 1.6],
          [0.8, 1, 2.4],
          [0.6, 2, 1.8],
          [0.45, 2, 3],
          [0.3, 3, 2.2],
          [0.5, 0, 2],
        ]),
        all = L.reduce((s, t) => s + t.a, 0),
        k = 1.2 + r(),
        p = r() * TAU;
      return [
        {
          f: (u, v) => (sum(L, u + 0.12 * sin(TAU * u + k * v + p), v) / all) * 10 * d,
          n: 6,
          pens: pens(r, 6, 0, 0.5, 1.5),
        },
      ];
    },
    rings(r, d) {
      const K = max(1, round(2 * d)),
        L = waves(r, [
          [0.05, 1, 1.5],
          [0.03, 0, 2.5],
        ]);
      return [{ f: (u, v) => honey(K * u + sum(L, u, v), K * v) / 0.085, n: 5, pens: pens(r, 5, 0, 0.5, 1.4) }];
    },
    net(r, d) {
      const M = max(2, round(4 * d)),
        N = M * (0.6 + 0.5 * r()),
        one = (s, first) => {
          const L = tame(
            waves(r, [
              [M * 0.05, 1, 1.5],
              [M * 0.25, 0, 0.8],
            ]),
            0.5 * M,
            'ku',
          );
          return { f: (u, v) => M * u + s * N * v + sum(L, u, v), n: M, pens: pens(r, M, first, 0.5, 1.4) };
        };
      return [one(1, 0), one(-1, 1)];
    },
    note(r, d) {
      const N = max(3, round(5 * d)),
        ku = 1 + floor(r() * 2),
        A = N * (0.28 + 0.1 * r()),
        a = [0.6 + r() * 0.8, r() * TAU],
        b = [1.5 + r() * 2, r() * TAU];
      return [0, 1, 2].map(l => ({
        f: (u, v) =>
          N * v +
          A * (0.75 + 0.25 * sin(a[0] * v + a[1])) * sin(TAU * ku * u + (l * TAU) / 3 + 0.8 * sin(b[0] * v + b[1])),
        n: 2,
        pens: pens(r, 2, l, 0.6, 1.2),
      }));
    },
    scribble(r, d) {
      const S = waves(r, [
          [1, 1, 8],
          [0.8, 2, 11],
          [0.6, 0, 9],
          [0.5, 3, 15],
        ]),
        all = S.reduce((s, t) => s + t.a, 0);
      return [0, 1, 2].map(l => {
        const L = Array.from({ length: 7 }, () => {
            const ku = 1 + floor(r() * 6);
            return { a: (0.4 + r()) / (1 + 0.25 * ku), ku, kv: (r() * 2 - 1) * 28, p: r() * TAU };
          }),
          n = L.reduce((s, t) => s + t.a, 0);
        return {
          f(u, v) {
            const s = 0.5 + (0.5 * sum(S, u, v)) / all;
            return ((sum(L, u, v) / n) * (0.12 + 2.2 * s * s * s) * d) / 0.32;
          },
          n: 3,
          pens: pens(r, 3, l, 0.55, 1.1),
        };
      });
    },
  };

  /* ---------- lines through a field, as long strokes ---------- */
  function contours(F, w, h, skip) {
    // -> [{ n: which level, P: points }]
    const ends = new Map(),
      seg = [],
      key = (e, n) => e * 512 + mod(n, 512),
      add = (k, i) => {
        const L = ends.get(k);
        if (L) L.push(i);
        else ends.set(k, [i]);
      };
    for (let j = 0; j < h - 1; j++)
      for (let i = 0; i < w - 1; i++) {
        const p = j * w + i;
        if (skip && skip[p]) continue;
        const a = F[p],
          b = F[p + 1],
          c = F[p + w + 1],
          d = F[p + w],
          lo = ceil(min(a, b, c, d)),
          hi = floor(max(a, b, c, d));
        if (hi - lo > 5) continue;
        for (let n = lo; n <= hi; n++) {
          const C = [],
            cut = (s, t, e, x, y, dx, dy) => {
              if (s < n != t < n) {
                const f = (n - s) / (t - s);
                C.push([key(e, n), x + dx * f, y + dy * f]);
              }
            };
          cut(a, b, 2 * p, i, j, 1, 0);
          cut(b, c, 2 * (p + 1) + 1, i + 1, j, 0, 1);
          cut(d, c, 2 * (p + w), i, j + 1, 1, 0);
          cut(a, d, 2 * p + 1, i, j, 0, 1);
          for (let q = 0; q + 1 < C.length; q += 2) {
            const s = { n, a: C[q], b: C[q + 1], used: false };
            add(s.a[0], seg.length);
            add(s.b[0], seg.length);
            seg.push(s);
          }
        }
      }
    const out = [],
      go = (k, i) => {
        // walk on from the end k of piece i
        const P = [];
        for (;;) {
          const j = (ends.get(k) || []).find(j => j != i && !seg[j].used);
          if (j == null) return P;
          const s = seg[j],
            e = s.a[0] == k ? s.b : s.a;
          s.used = true;
          P.push([e[1], e[2]]);
          k = e[0];
          i = j;
        }
      };
    seg.forEach((s, i) => {
      if (s.used) return;
      s.used = true;
      const P = [...go(s.a[0], i).reverse(), [s.a[1], s.a[2]], [s.b[1], s.b[2]], ...go(s.b[0], i)];
      if (P.length > 3) out.push({ n: s.n, P });
    });
    return out;
  }
  function lines(kind, Z, w, h, sep, o) {
    // o: { seed, dense, slide } -> strokes { P, c, w }, measured in places
    const { u, far } = phase(Z, w, h, sep),
      skip = cliffs(u, w, h, min(sep(0), sep(1)), max(sep(0), sep(1))),
      out = [],
      F = new Float32Array(w * h);
    for (const l of (DRAW[kind] || DRAW.strings)(dice(o.seed), o.dense)) {
      for (let j = 0, p = 0; j < h; j++) for (let i = 0; i < w; i++, p++) F[p] = l.f(u[p] + (o.slide || 0), j / far);
      for (const { n, P } of contours(F, w, h, skip)) out.push({ P, ...l.pens[mod(n, l.n)] });
    }
    return out;
  }
  const O = { phase, contours, lines, KINDS: Object.keys(DRAW) };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Phase = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
