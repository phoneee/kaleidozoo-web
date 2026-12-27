/* Two more ways to draw strands: ribbons whose width follows the geometry (for the hyperbolic plane), and ribbons in space seen from any side. */
(function (root) {
  'use strict';
  const PR = typeof module != 'undefined' && module.exports ? require('./prints.js') : root.Prints,
    { min, max, abs, hypot, floor, round, sqrt } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    TAU = Math.PI * 2;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    css = c => '#' + c.map(v => clamp(round(v), 0, 255).toString(16).padStart(2, '0')).join(''),
    blend = (a, b, t) => css(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

  /* ---------- ribbons of changing width.  strand: { X, Y, S (scale at each point), cross: [{ i, over }], closed } ---------- */
  function bands(strands, st, unit) {
    // unit: ribbon cell in drawing units where the scale is 1
    const W = st.w * unit,
      B = st.b * unit,
      G = st.g * unit;
    let box = [Infinity, Infinity, -Infinity, -Infinity];
    const L = strands.map(s => {
      const n = s.X.length,
        m = s.closed ? n : n - 1,
        C = new Float64Array(m + 1),
        T = new Float64Array(2 * n);
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % n;
        C[i + 1] = C[i] + hypot(s.X[j] - s.X[i], s.Y[j] - s.Y[i]);
      }
      for (let i = 0; i < n; i++) {
        const a = s.closed ? (i + n - 1) % n : max(0, i - 1),
          b = s.closed ? (i + 1) % n : min(n - 1, i + 1);
        let x = s.X[b] - s.X[a],
          y = s.Y[b] - s.Y[a],
          l = hypot(x, y);
        if (l < 1e-12) {
          x = 1;
          y = 0;
          l = 1;
        }
        T[2 * i] = x / l;
        T[2 * i + 1] = y / l;
        const e = (W / 2 + B) * s.S[i];
        box[0] = min(box[0], s.X[i] - e);
        box[1] = min(box[1], s.Y[i] - e);
        box[2] = max(box[2], s.X[i] + e);
        box[3] = max(box[3], s.Y[i] + e);
      }
      return { ...s, n, m, C, T, len: C[m] };
    });
    L.sort((a, b) => b.len - a.len);
    L.forEach((s, i) => {
      const col = st.colors[(s.ci != null ? s.ci : i) % st.colors.length];
      s.color = PR.tint(col);
      s.print = PR.of(col);
      const P = s.cross,
        c = P.length;
      s.patches = [];
      P.forEach((p, k) => {
        if (!p.over) return;
        const at = s.C[p.i],
          prev = c > 1 ? s.C[P[(k + c - 1) % c].i] : at - s.len,
          next = c > 1 ? s.C[P[(k + 1) % c].i] : at + s.len,
          a = (((at - prev) % s.len) + s.len) % s.len || s.len,
          b = (((next - at) % s.len) + s.len) % s.len || s.len,
          h = ((W / 2 + B + G) / (p.sin || 1) + unit * 0.05) * s.S[p.i];
        s.patches.push({ at, a: at - min(h, a * 0.47), b: at + min(h, b * 0.47), w: s.S[p.i] });
      });
    });
    if (!L.length) box = [-1, -1, 1, 1];
    return { bands: true, strands: L, W, B, G, st, unit, box, total: L.reduce((a, s) => a + s.len, 0) };
  }
  function spot(s, x) {
    // point, direction and scale at distance x along the strand
    if (s.closed) {
      x %= s.len;
      if (x < 0) x += s.len;
    } else x = clamp(x, 0, s.len);
    let lo = 0,
      hi = s.m;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      s.C[m] <= x ? (lo = m) : (hi = m);
    }
    const j = (lo + 1) % s.n,
      t = (x - s.C[lo]) / (s.C[lo + 1] - s.C[lo] || 1);
    let u = s.T[2 * lo] + (s.T[2 * j] - s.T[2 * lo]) * t,
      v = s.T[2 * lo + 1] + (s.T[2 * j + 1] - s.T[2 * lo + 1]) * t;
    const l = hypot(u, v) || 1;
    return [
      s.X[lo] + (s.X[j] - s.X[lo]) * t,
      s.Y[lo] + (s.Y[j] - s.Y[lo]) * t,
      u / l,
      v / l,
      s.S[lo] + (s.S[j] - s.S[lo]) * t,
    ];
  }
  function strip(s, a, b, h) {
    // the outline of a stretch of ribbon, half-width h times the scale
    const P = [spot(s, a)],
      i0 = floor(a / s.len) * s.m,
      add = i => {
        const j = ((i % s.m) + s.m) % s.m;
        P.push([s.X[j], s.Y[j], s.T[2 * j], s.T[2 * j + 1], s.S[j]]);
      };
    let lo = 0,
      hi = s.m;
    const x = a - floor(a / s.len) * s.len;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      s.C[m] <= x ? (lo = m) : (hi = m);
    }
    const e = s.len * 1e-7;
    for (let i = i0 + lo + 1; ; i++) {
      const c = floor(i / s.m) * s.len + s.C[((i % s.m) + s.m) % s.m];
      if (c >= b - e) break;
      if (c > a + e) add(i);
      if (P.length > s.m + 3) break;
    }
    P.push(spot(s, b));
    const l = [],
      r = [];
    for (const p of P) {
      const w = h * p[4];
      l.push([p[0] - p[3] * w, p[1] + p[2] * w]);
      r.push([p[0] + p[3] * w, p[1] - p[2] * w]);
    }
    return [l, r.reverse()];
  }
  /* the print on such a band: measured in band widths of the place, so that it shrinks with the band */
  function press(P, s, pen, lo, hi, px) {
    // lo, hi: distances along the strand; px: pixels per drawing unit; without lo all of it
    const U =
        s.U ||
        (s.U = (() => {
          const U = new Float64Array(s.m + 1);
          for (let i = 0; i < s.m; i++) U[i + 1] = U[i] + ((s.C[i + 1] - s.C[i]) * 2) / (s.S[i] + s.S[(i + 1) % s.n]);
          return U;
        })()),
      L = U[s.m],
      C = s.cells || (s.cells = PR.lay(s.print.p, P.W, L, s.closed)),
      h = P.W / 2,
      seek = (A, v) => {
        let a = 0,
          b = s.m;
        while (b - a > 1) {
          const m = (a + b) >> 1;
          A[m] <= v ? (a = m) : (b = m);
        }
        return a;
      };
    const u = c => {
        const k = s.closed ? floor(c / s.len) : 0,
          v = c - k * s.len,
          i = seek(s.C, v);
        return k * L + U[i] + (U[i + 1] - U[i]) * clamp((v - s.C[i]) / (s.C[i + 1] - s.C[i] || 1), 0, 1);
      },
      at = (v, t) => {
        if (s.closed) {
          v %= L;
          if (v < 0) v += L;
        }
        const i = seek(U, v),
          j = (i + 1) % s.n,
          f = clamp((v - U[i]) / (U[i + 1] - U[i] || 1), 0, 1),
          mix = (a, b) => a + (b - a) * f,
          x = mix(s.T[2 * i], s.T[2 * j]),
          y = mix(s.T[2 * i + 1], s.T[2 * j + 1]),
          l = hypot(x, y) || 1,
          w = h * t * mix(s.S[i], s.S[j]);
        return [mix(s.X[i], s.X[j]) - (y / l) * w, mix(s.Y[i], s.Y[j]) + (x / l) * w];
      };
    const all = lo == null && s.closed,
      a = lo == null ? 0 : u(lo),
      b = lo == null ? L : u(hi);
    for (const d of s.closed && !all ? [0, ...(a < 0 ? [-L] : []), ...(b > L ? [L] : [])] : [0])
      for (const c of C) {
        if ((!all && (c.b + d <= a || c.a + d >= b)) || P.W * s.S[seek(U, clamp((c.a + c.b) / 2, 0, L))] * px < 3)
          continue;
        for (const Q of all
          ? [c.P]
          : PR.clip(d ? { a: c.a + d, b: c.b + d, P: c.P.map(q => [q[0] + d, q[1]]) } : c, a, b)) {
          Q.forEach((q, i) => {
            const [x, y] = at(q[0], q[1]);
            i ? pen.lineTo(x, y) : pen.moveTo(x, y);
          });
          pen.closePath();
        }
      }
  }
  const run = (c, Q, move) => {
    move ? c.moveTo(Q[0][0], Q[0][1]) : c.lineTo(Q[0][0], Q[0][1]);
    const n = Q.length;
    for (let i = 0; i < n - 1; i++) {
      const p = Q[max(0, i - 1)],
        a = Q[i],
        b = Q[i + 1],
        q = Q[min(n - 1, i + 2)];
      c.bezierCurveTo(
        a[0] + (b[0] - p[0]) / 6,
        a[1] + (b[1] - p[1]) / 6,
        b[0] - (q[0] - a[0]) / 6,
        b[1] - (q[1] - a[1]) / 6,
        b[0],
        b[1],
      );
    }
  };
  /* fewer points for bands that are small on the page: px is the number of pixels per drawing unit that the picture should still look right at */
  const few = z => (z < 7 ? 8 : z < 18 ? 4 : z < 46 ? 2 : 1);
  const sparse = (L, unit, px, least = 1) =>
    L.map(s => {
      const m = s.X.length,
        q = max(least, s.closed ? 1 : few(unit * s.S[m >> 1] * px)),
        n = s.closed ? m / q : (m - 1) / q + 1;
      if (q == 1 || n % 1) return s;
      const pick = A => Array.from({ length: n }, (_, i) => A[i * q]);
      return { ...s, X: pick(s.X), Y: pick(s.Y), S: pick(s.S), cross: s.cross.map(c => ({ ...c, i: c.i / q })) };
    });
  /* a flat or hyperbolic weave seen through the motion M, as bands.  o: k (0 flat, -1 hyperbolic), R (radius of the disc, or the scale of a flat sheet), unit, st, px (screen pixels per drawing unit), least (keep at most every least-th point), fine (every point) */
  function sheet(strands, M, o) {
    const { k, R } = o,
      big = o.unit * R * (o.px || 1);
    return bands(
      strands.map(s => {
        const m = s.pts.length,
          h = s.pts[m >> 1],
          z = k ? big / (1 + M[2][0] * h[0] + M[2][1] * h[1] + M[2][2] * h[2]) : big,
          q = o.fine ? 1 : max(o.least || 1, s.closed ? 1 : few(z)),
          n = s.closed ? floor(m / q) : floor((m - 1) / q) + 1,
          X = new Float64Array(n),
          Y = new Float64Array(n),
          S = new Float64Array(n); // small bands need fewer points
        for (let i = 0; i < n; i++) {
          const p = s.pts[i * q],
            x = M[0][0] * p[0] + M[0][1] * p[1] + M[0][2] * p[2],
            y = M[1][0] * p[0] + M[1][1] * p[1] + M[1][2] * p[2],
            f = k ? 1 / (1 + M[2][0] * p[0] + M[2][1] * p[1] + M[2][2] * p[2]) : R;
          X[i] = (k ? R : 1) * x * f;
          Y[i] = (k ? R : 1) * y * f;
          S[i] = k ? 2 * f : 1;
        }
        return {
          X,
          Y,
          S,
          cross: q > 1 ? s.cross.map(c => ({ ...c, i: c.i / q })) : s.cross,
          closed: s.closed,
          ci: s.ci,
          r: min(1, hypot(X[n >> 1], Y[n >> 1]) / (k ? R : 290)),
        };
      }),
      o.st,
      o.unit * (k ? R / 2 : R),
    );
  }
  const ribbon = (c, s, a, b, h) => {
    if (b - a < 1e-9) return;
    const [l, r] = strip(s, a, b, h);
    run(c, l, true);
    run(c, r, false);
    if (c.d) c.closePath();
  }; // a fill closes its outlines by itself, and asking a canvas to do it is slow: only the SVG pen writes it down
  function paintBands(c, P, prog, px = 1) {
    // px: screen pixels per drawing unit, so that patches too small to see are left out
    const { W, B, G } = P,
      tiny = 1.1 / px,
      all = (h, e, col, patch) => {
        for (const [i, s] of P.strands.entries()) {
          const p = prog ? prog[i] : s.len;
          if (p <= 0) continue;
          const q = s.q || (s.q = {}),
            k = patch + '|' + h;
          let path = !prog || p >= s.len ? q[k] : null;
          if (!path) {
            path = new Path2D();
            if (!patch) ribbon(path, s, 0, p, h);
            else
              for (const z of s.patches) {
                if (z.w * W < tiny || z.a > p) continue;
                ribbon(path, s, z.a - e * z.w, min(p, z.b + e * z.w), h);
              }
            if (p >= s.len) q[k] = path;
          }
          if (col) c.fillStyle = col == 1 ? s.color : col;
          c.fill(path);
        }
      };
    const inked = over =>
      P.strands.forEach((s, i) => {
        if (!s.print) return;
        const p = prog ? prog[i] : s.len;
        if (p <= 0) return;
        const q = s.q || (s.q = {}),
          k = 'print' + over + round(Math.log2(px) * 2),
          full = p >= s.len;
        let path = full && q[k];
        if (!path) {
          path = new Path2D();
          if (!over) full ? press(P, s, path, null, null, px) : press(P, s, path, 0, p, px);
          else
            for (const z of s.patches)
              if (z.w * W * px > 3 && z.a < p)
                press(P, s, path, z.a - 0.05 * P.unit * z.w, min(p, z.b + 0.05 * P.unit * z.w), px);
          if (full) q[k] = path;
        }
        c.fillStyle = s.print.d;
        c.fill(path);
      });
    if (B) all(W / 2 + B, 0, P.st.ink, 0);
    all(W / 2, 0, 1, 0);
    inked(0);
    if (G) {
      c.globalCompositeOperation = 'destination-out';
      all(W / 2 + B + G, 0, '#000', 1);
      c.globalCompositeOperation = 'source-over';
    }
    const e = P.unit * 0.012;
    if (B) all(W / 2 + B, e, P.st.ink, 1);
    all(W / 2, e * 2.6, 1, 1);
    inked(1);
  }
  const spread = (P, u, together) => {
    u = clamp(u, 0, 1);
    if (together) return P.strands.map(s => s.len * u);
    let r = u * P.total;
    return P.strands.map(s => {
      const x = clamp(r, 0, s.len);
      r -= s.len;
      return u >= 1 ? s.len : x;
    });
  };
  const printed = (s, f) => {
    if (!s.print) return '';
    const p = new Pen(1);
    f(p);
    return p.s.length ? `<path fill="${s.print.d}" d="${p}"/>` : '';
  };
  class Pen {
    constructor(d = 2) {
      this.s = [];
      this.d = 10 ** d;
    }
    n(x) {
      return (round(x * this.d) / this.d || 0) + '';
    }
    moveTo(x, y) {
      this.s.push('M', this.n(x), ' ', this.n(y));
    }
    lineTo(x, y) {
      this.s.push('L', this.n(x), ' ', this.n(y));
    }
    bezierCurveTo(a, b, c, d, e, f) {
      this.s.push('C', [a, b, c, d, e, f].map(v => this.n(v)).join(' '));
    }
    closePath() {
      this.s.push('Z');
    }
    toString() {
      return this.s.join('');
    }
  }
  function svgBands(P, ground) {
    // the same picture as paths; gaps are painted in the ground colour, or cut out with a mask when there is none
    const { W, B, G } = P,
      o = [],
      path = (f, s) => {
        const p = new Pen();
        f(p, s);
        return p.toString();
      },
      tiny = 0.5,
      some = s => s.patches.filter(z => z.w * W > tiny),
      e = P.unit * 0.012,
      box = P.box;
    const base = `<g>${P.strands.map(s => (B ? `<path fill="${P.st.ink}" d="${path(p => ribbon(p, s, 0, s.len, W / 2 + B))}"/>` : '')).join('')}${P.strands.map(s => `<path fill="${s.color}" d="${path(p => ribbon(p, s, 0, s.len, W / 2))}"/>`).join('')}${P.strands.map(s => printed(s, p => press(P, s, p, null, null, 1.5))).join('')}</g>`,
      gaps = P.strands.map(s => path(p => some(s).forEach(z => ribbon(p, s, z.a, z.b, W / 2 + B + G)))).join('');
    if (G && !ground)
      o.push(
        `<mask id="gap" maskUnits="userSpaceOnUse" x="${box[0]}" y="${box[1]}" width="${box[2] - box[0]}" height="${box[3] - box[1]}"><rect x="${box[0]}" y="${box[1]}" width="${box[2] - box[0]}" height="${box[3] - box[1]}" fill="#fff"/><path d="${gaps}" fill="#000"/></mask>`,
        base.replace('<g>', '<g mask="url(#gap)">'),
      );
    else o.push(base, G ? `<path d="${gaps}" fill="${ground}"/>` : '');
    if (B)
      o.push(
        `<path fill="${P.st.ink}" d="${P.strands.map(s => path(p => some(s).forEach(z => ribbon(p, s, z.a - e * z.w, z.b + e * z.w, W / 2 + B)))).join('')}"/>`,
      );
    for (const c of new Set(P.strands.map(s => s.color)))
      o.push(
        `<path fill="${c}" d="${P.strands
          .filter(s => s.color == c)
          .map(s => path(p => some(s).forEach(z => ribbon(p, s, z.a - 2.6 * e * z.w, z.b + 2.6 * e * z.w, W / 2))))
          .join('')}"/>`,
      );
    for (const s of P.strands)
      o.push(
        printed(s, p =>
          some(s).forEach(z => press(P, s, p, z.a - 0.05 * P.unit * z.w, z.b + 0.05 * P.unit * z.w, 1.5)),
        ),
      );
    return o.filter(Boolean).join('\n');
  }

  /* ---------- ribbons in space.  strand: { pts, hgt?, nrm?, scale?, closed, node: points between two crossings }; ball: the points are their own normals ---------- */
  function space(strands, o = {}) {
    // o: ball, tube (no surface under it), faces: [{ p, n }], lift, unit, solid
    const L = strands.map(s => {
      const n = s.pts.length,
        m = s.closed ? n : n - 1,
        C = [0];
      for (let i = 0; i < m; i++) {
        const a = s.pts[i],
          b = s.pts[(i + 1) % n];
        C.push(C[i] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      }
      return { ...s, n, m, C, len: C[m] };
    });
    if (!o.keep) L.sort((a, b) => b.len - a.len);
    return { space: true, strands: L, total: L.reduce((a, s) => a + s.len, 0), ...o };
  }
  const D = 4.6; // how far the eye is, in radii
  function view(P, M, st, R, prog, extra = {}) {
    // the picture as short pieces of ribbon, far ones first
    const out = [],
      lift = P.lift == null ? 0.045 : P.lift,
      W = st.w * P.unit * R,
      B = st.b * P.unit * R,
      G = st.g * P.unit * R,
      bg = extra.bg || '#103c43',
      solid = P.solid,
      rot = v => [
        M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
        M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
        M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
      ],
      memo = new Map(),
      shade = (c, t) => {
        const k = round(clamp(t, 0, 1) * 32),
          id = c + k;
        if (!memo.has(id)) memo.set(id, blend(c, bg, k / 32));
        return memo.get(id);
      };
    let tip = null;
    P.strands.forEach((s, si) => {
      const col0 = st.colors[(s.ci != null ? s.ci : si) % st.colors.length],
        col = PR.tint(col0),
        print = PR.of(col0),
        W3 = st.w * P.unit,
        cells =
          print &&
          (s.cells && s.kind == print.p + W3
            ? s.cells
            : ((s.kind = print.p + W3), (s.cells = PR.lay(print.p, W3, s.len, s.closed)))),
        lim = prog ? prog[si] : s.len;
      if (lim <= 0) return;
      const n = s.n,
        Q = new Array(n),
        surf = P.ball || s.nrm;
      const raw = i => {
        const j = ((i % n) + n) % n,
          p = s.pts[j],
          N = P.ball ? p : s.nrm && s.nrm[j],
          h = s.hgt ? s.hgt[j] * lift : 0;
        return N ? [p[0] + N[0] * h, p[1] + N[1] * h, p[2] + N[2] * h] : p;
      };
      const at = i => {
        const j = ((i % n) + n) % n;
        if (Q[j]) return Q[j];
        const p = raw(j),
          v = rot(p),
          f = D / (D - v[2]),
          a = raw(s.closed ? j - 1 : max(0, j - 1)),
          b = raw(s.closed ? j + 1 : min(n - 1, j + 1)),
          t = rot([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
          k = s.scale ? s.scale[j] : 1;
        let o,
          nz = null;
        if (surf) {
          const N = rot(P.ball ? s.pts[j] : s.nrm[j]);
          nz = N[0] * -v[0] + N[1] * -v[1] + N[2] * (D - v[2]);
          nz /= hypot(v[0], v[1], D - v[2]) || 1;
          let c = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]];
          const l = hypot(...c) || 1;
          c = c.map(x => x / l);
          o = [(c[0] + (v[0] * c[2]) / (D - v[2])) * f * k, (c[1] + (v[1] * c[2]) / (D - v[2])) * f * k];
        } // the ribbon lies flat on the surface, so it narrows as the surface turns away
        else {
          const x = t[0] + (v[0] * t[2]) / (D - v[2]),
            y = t[1] + (v[1] * t[2]) / (D - v[2]),
            l = hypot(x, y);
          o = l > 1e-9 ? [(-y / l) * f * k, (x / l) * f * k] : [f * k, 0];
        }
        return (Q[j] = { x: R * v[0] * f, y: R * v[1] * f, z: v[2], o, nz, f: f * k });
      };
      if (!surf)
        for (let i = 1; i < n; i++) {
          const a = at(i - 1).o,
            b = at(i).o;
          if (a[0] * b[0] + a[1] * b[1] < 0) ((b[0] = -b[0]), (b[1] = -b[1]));
        }
      const g = s.node || max(2, round(n / max(12, s.len / (P.unit * st.w * 1.7)))),
        off = surf ? floor(g / 2) : 0,
        cuts = [];
      if (surf)
        for (let z = 0; z * g < s.m; z++) cuts.push([z * g - off, min(z * g - off + g, s.closed ? s.m - off : s.m)]);
      else {
        const low = new Uint8Array(s.m);
        for (let i = 0; i < s.m; i++) {
          const a = at(i),
            b = at(i + 1),
            d = s.C[i + 1] - s.C[i];
          if (hypot(b.x - a.x, b.y - a.y) < ((0.5 * R * (a.f + b.f)) / 2) * d)
            for (let q = -1; q < 2; q++) {
              const j = i + q;
              if (s.closed || (j >= 0 && j < s.m)) low[((j % s.m) + s.m) % s.m] = 1;
            }
        }
        let first = 0;
        if (s.closed) while (first < s.m && low[first]) first++;
        if (first == s.m) first = 0;
        for (let i = 0; i < s.m;) {
          const b = low[(first + i) % s.m];
          let e = i + 1;
          while (e < s.m && low[(first + e) % s.m] == b && (b || e - i < g)) e++;
          cuts.push([first + i, first + e, b]);
          i = e;
        }
      }
      for (let [a, b, ball] of cuts) {
        if (!s.closed) a = max(0, a);
        const sa = a < 0 ? s.C[a + s.m] - s.len : a > s.m ? s.C[a - s.m] : s.C[a % (s.m + 1)],
          pts = [];
        if (prog && s.closed && a < 0 && lim < s.len) a = 0;
        if ((a < 0 ? 0 : sa) >= lim) continue;
        for (let i = a; i <= b; i++) {
          const c = i < 0 ? 0 : i > s.m ? s.C[i - s.m] + (a > s.m ? 0 : s.len) : s.C[i],
            far = i < 0 ? s.C[i + s.m] - s.len : i > s.m ? s.C[i - s.m] + s.len : s.C[i];
          if (c > lim + 1e-9 && lim < s.len) {
            const u = i - 1 < 0 ? 0 : i - 1 > s.m ? s.C[i - 1 - s.m] : s.C[i - 1],
              t = clamp((lim - u) / (c - u || 1), 0, 1),
              A = at(i - 1),
              E = at(i),
              e = { x: A.x + (E.x - A.x) * t, y: A.y + (E.y - A.y) * t, z: A.z, o: A.o, nz: A.nz, f: A.f, u: lim };
            if (pts.length) {
              pts.push(e);
              tip = e;
            }
            break;
          }
          pts.push(print ? { ...at(i), u: far } : at(i));
        }
        if (pts.length < 2) continue;
        const parts = [pts],
          mid = pts[min(pts.length - 1, surf ? off : pts.length >> 1)];
        if (surf) {
          const cutAt = q => {
            for (let i = 1; i < q.length; i++) {
              const A = q[i - 1],
                E = q[i];
              if (A.nz < 0 == E.nz < 0) continue;
              const t = A.nz / (A.nz - E.nz),
                m = {
                  x: A.x + (E.x - A.x) * t,
                  y: A.y + (E.y - A.y) * t,
                  z: A.z + (E.z - A.z) * t,
                  o: [A.o[0] + (E.o[0] - A.o[0]) * t, A.o[1] + (E.o[1] - A.o[1]) * t],
                  nz: 0,
                  f: A.f,
                  u: A.u + (E.u - A.u) * t,
                };
              return [
                [...q.slice(0, i), { ...m, nz: A.nz < 0 ? -1e-9 : 1e-9 }],
                ...cutAt([{ ...m, nz: E.nz < 0 ? -1e-9 : 1e-9 }, ...q.slice(i)]),
              ];
            }
            return [q];
          };
          parts.splice(0, 1, ...cutAt(pts));
        } // a ribbon that goes over the horizon is cut there
        for (const q of parts) {
          const c = q[q.length >> 1],
            nz = c.nz;
          if (solid && surf && nz < 0) continue;
          const fade = v =>
              !surf
                ? 0.5 * clamp((0.8 - v.z) / 1.8, 0, 1)
                : solid
                  ? 0.34 * clamp(1 - v.nz, 0, 1)
                  : nz < 0
                    ? 0.7 - 0.1 * clamp(-v.nz, 0, 1)
                    : 0.16 * clamp(1 - v.nz, 0, 1),
            A = q[0],
            E = q[q.length - 1],
            fa = fade(A),
            fe = fade(E),
            fm = (fa + fe) / 2;
          out.push({
            z: q.includes(mid) ? mid.z : (A.z + E.z) / 2,
            pts: q,
            si,
            i: a,
            c: shade(col, fa),
            e: shade(col, fe),
            k: B ? shade(st.ink, fm * 0.75) : null,
            halo: !!surf,
            ball: ball && q.length > 2 ? q.map(v => shade(col, fade(v))) : null,
            pr:
              print && !(ball && q.length > 2) && W * c.f > 3.4
                ? { c: shade(print.d, fm), L: onto(cells, q, W / 2, s.closed ? s.len : 0) }
                : null,
          });
        }
      }
    });
    if (!P.ball && !P.faces) {
      const cell = (W + 2 * B + 2 * G) * 1.05 || 1,
        H = new Map(),
        key = (x, y) => floor(x / cell) * 92821 + floor(y / cell);
      out.forEach((s, q) =>
        s.pts.forEach(p => {
          const k = key(p.x, p.y);
          H.has(k) ? H.get(k).push(q, p) : H.set(k, [q, p]);
        }),
      );
      out.forEach((s, q) => {
        const n = P.strands[s.si].m;
        s.halo = s.pts.some(p => {
          for (let dx = -1; dx < 2; dx++)
            for (let dy = -1; dy < 2; dy++) {
              const l = H.get(key(p.x + dx * cell, p.y + dy * cell));
              if (l)
                for (let i = 0; i < l.length; i += 2) {
                  const t = out[l[i]];
                  if (
                    t.z >= s.z - 0.5 * P.unit * st.w ||
                    (t.si == s.si && min(abs(t.i - s.i), n - abs(t.i - s.i)) < 4 * s.pts.length)
                  )
                    continue;
                  if (hypot(l[i + 1].x - p.x, l[i + 1].y - p.y) < cell) return true;
                }
            }
          return false;
        });
      });
    } // a gap only where one part really passes over another
    if (solid && P.faces)
      for (const F of P.faces) {
        const v = F.p.map(rot),
          n = rot(F.n),
          c = v.reduce((s, p) => [s[0] + p[0] / v.length, s[1] + p[1] / v.length, s[2] + p[2] / v.length], [0, 0, 0]);
        if (n[0] * -c[0] + n[1] * -c[1] + n[2] * (D - c[2]) <= 0) continue;
        out.push({
          z: c[2] - lift * 1.6 - 0.01,
          face: v.map(p => {
            const f = D / (D - p[2]);
            return [R * p[0] * f, R * p[1] * f];
          }),
          c: blend(bg, st.ink, clamp(0.25 + 0.5 * (1 - n[2]), 0, 0.85)),
        });
      }
    out.sort((a, b) => a.z - b.z);
    return {
      L: out,
      W,
      B,
      G,
      tip,
      body: solid && P.ball ? { r: ((R * D) / sqrt(D * D - 1)) * 0.985, c: blend(bg, st.ink, 0.42) } : null,
    };
  }
  function onto(cells, q, h, len) {
    // the print on one piece of ribbon in space, as polygons on the page
    const n = q.length,
      a = q[0].u,
      b = q[n - 1].u,
      e = (1.2 * (b - a)) / (hypot(q[n - 1].x - q[0].x, q[n - 1].y - q[0].y) || 1),
      o = [],
      at = (u, t) => {
        let i = 1;
        while (i < n - 1 && q[i].u < u) i++;
        const A = q[i - 1],
          B = q[i],
          f = (u - A.u) / (B.u - A.u || 1),
          m = (x, y) => x + (y - x) * f;
        return [m(A.x, B.x) + m(A.o[0], B.o[0]) * h * t, m(A.y, B.y) + m(A.o[1], B.o[1]) * h * t];
      };
    if (!(b > a)) return o;
    for (const d of len ? [0, ...(a - e < 0 ? [-len] : []), ...(b + e > len ? [len] : [])] : [0])
      for (const c of cells) {
        if (c.b + d <= a - e || c.a + d >= b + e) continue;
        for (const Q of PR.clip(
          d ? { a: c.a + d, b: c.b + d, P: c.P.map(p => [p[0] + d, p[1]]) } : c,
          a - min(e, (b - a) * 0.2),
          b + min(e, (b - a) * 0.2),
        ))
          o.push(Q.map(p => at(p[0], p[1])));
      }
    return o;
  }
  function slab(c, s, h, e) {
    // one piece of ribbon, half-width h, reaching e pixels past both ends
    const n = s.pts.length,
      L = [],
      R = [],
      q = s.pts,
      ext = (p, r) => {
        const x = p.x - r.x,
          y = p.y - r.y,
          l = hypot(x, y) || 1;
        return [(x / l) * e, (y / l) * e];
      },
      a = ext(q[0], q[1]),
      b = ext(q[n - 1], q[n - 2]);
    q.forEach((p, i) => {
      const d = i == 0 ? a : i == n - 1 ? b : [0, 0];
      L.push([p.x + d[0] + p.o[0] * h, p.y + d[1] + p.o[1] * h]);
      R.push([p.x + d[0] - p.o[0] * h, p.y + d[1] - p.o[1] * h]);
    });
    R.reverse();
    run(c, L, true);
    run(c, R, false);
    if (c.d) c.closePath();
  }
  const across = (s, h) => {
    const q = s.pts,
      n = q.length,
      end = (p, r) => {
        const x = p.x - r.x,
          y = p.y - r.y,
          l = hypot(x, y) || 1;
        return [x / l, y / l];
      },
      a = end(q[0], q[1]),
      b = end(q[n - 1], q[n - 2]),
      big = 60 * h;
    return [
      [q[0], a],
      [q[n - 1], b],
    ].map(([p, d]) => [
      [p.x + d[0] * 0.4 - d[1] * big, p.y + d[1] * 0.4 + d[0] * big],
      [p.x + d[0] * 0.4 + d[1] * big, p.y + d[1] * 0.4 - d[0] * big],
      [p.x + d[0] * 0.4 + d[1] * big - d[0] * big, p.y + d[1] * 0.4 - d[0] * big - d[1] * big],
      [p.x + d[0] * 0.4 - d[1] * big - d[0] * big, p.y + d[1] * 0.4 + d[0] * big - d[1] * big],
    ]);
  }; // the half planes on this side of each joint
  function paintSpace(c, Q, cutGap) {
    c.lineJoin = 'round';
    if (Q.body) {
      c.fillStyle = Q.body.c;
      c.beginPath();
      c.arc(0, 0, Q.body.r, 0, TAU);
      c.fill();
    }
    const w = Q.W / 2,
      put = (s, h, e, col) => {
        c.fillStyle = col;
        c.beginPath();
        slab(c, s, h, e);
        c.fill();
      };
    for (const s of Q.L) {
      if (s.ball) {
        const row = h => {
          c.beginPath();
          for (const p of s.pts) {
            c.moveTo(p.x + h * p.f, p.y);
            c.arc(p.x, p.y, h * p.f, 0, TAU);
          }
          c.fill();
        };
        if (s.k || (Q.G && s.halo)) {
          c.save();
          for (const H of across(s, w + Q.B + Q.G)) {
            c.beginPath();
            H.forEach(p => c.lineTo(p[0], p[1]));
            c.closePath();
            c.clip();
          }
          if (Q.G && s.halo) {
            c.globalCompositeOperation = 'destination-out';
            c.fillStyle = '#000';
            row(w + Q.B + Q.G);
            c.globalCompositeOperation = 'source-over';
          }
          if (s.k) {
            c.fillStyle = s.k;
            row(w + Q.B);
          }
          c.restore();
        }
        s.pts
          .map((p, i) => [p, s.ball[i]])
          .sort((a, b) => a[0].z - b[0].z)
          .forEach(([p, col]) => {
            c.fillStyle = col;
            c.beginPath();
            c.arc(p.x, p.y, w * p.f, 0, TAU);
            c.fill();
          });
        continue;
      }
      if (s.face) {
        c.fillStyle = c.strokeStyle = s.c;
        c.lineWidth = 0.8;
        c.beginPath();
        s.face.forEach(p => c.lineTo(p[0], p[1]));
        c.closePath();
        c.fill();
        c.stroke();
        continue;
      }
      if (Q.G && s.halo) {
        if (cutGap || (!Q.body && !Q.solid)) {
          c.globalCompositeOperation = 'destination-out';
          put(s, w + Q.B + Q.G, 0, '#000');
          c.globalCompositeOperation = 'source-over';
        } else put(s, w + Q.B + Q.G, 0, Q.body.c);
      }
      if (s.k) put(s, w + Q.B, 0.4, s.k);
      let col = s.c;
      if (s.e != s.c) {
        const a = s.pts[0],
          b = s.pts[s.pts.length - 1];
        if (hypot(a.x - b.x, a.y - b.y) > 1) {
          col = c.createLinearGradient(a.x, a.y, b.x, b.y);
          col.addColorStop(0, s.c);
          col.addColorStop(1, s.e);
        }
      }
      put(s, w, 1.1, col);
      if (s.pr && s.pr.L.length) {
        c.fillStyle = s.pr.c;
        c.beginPath();
        for (const Q of s.pr.L) {
          Q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
          c.closePath();
        }
        c.fill();
      }
    }
  }
  function svgSpace(Q, ground) {
    let id = 0;
    const o = [];
    if (Q.body) o.push(`<circle r="${round(Q.body.r * 10) / 10}" fill="${Q.body.c}"/>`);
    const put = (s, h, e, col) => {
        const p = new Pen(1);
        slab(p, s, h, e);
        o.push(`<path d="${p}" fill="${col}"/>`);
      },
      w = Q.W / 2;
    for (const s of Q.L) {
      if (s.ball) {
        const d = x => round(x * 10) / 10,
          row = (h, col) =>
            s.pts.map(
              (p, i) => `<circle cx="${d(p.x)}" cy="${d(p.y)}" r="${d(h * p.f)}"${col ? '' : ` fill="${s.ball[i]}"`}/>`,
            ),
          H = across(s, w + Q.B + Q.G),
          g = Q.G && s.halo && ground;
        if (s.k || g) {
          id++;
          const clip = H.map(
            (P, i) =>
              `<clipPath id="c${id}${i}"><path d="M${P.map(p => d(p[0]) + ' ' + d(p[1])).join('L')}Z"/></clipPath>`,
          ).join('');
          o.push(
            clip,
            `<g clip-path="url(#c${id}0)"><g clip-path="url(#c${id}1)">${g ? `<g fill="${ground}">${row(w + Q.B + Q.G, 1).join('')}</g>` : ''}${s.k ? `<g fill="${s.k}">${row(w + Q.B, 1).join('')}</g>` : ''}</g></g>`,
          );
        }
        const c = row(w);
        o.push(
          ...s.pts
            .map((p, i) => [p.z, c[i]])
            .sort((a, b) => a[0] - b[0])
            .map(v => v[1]),
        );
        continue;
      }
      if (s.face) {
        const p = s.face.map(v => v.map(x => round(x * 10) / 10).join(' ')).join('L');
        o.push(`<path d="M${p}Z" fill="${s.c}" stroke="${s.c}" stroke-width=".8"/>`);
        continue;
      }
      const g = Q.body ? Q.body.c : ground;
      if (Q.G && s.halo && g) put(s, w + Q.B + Q.G, 0, g);
      if (s.k) put(s, w + Q.B, 0.4, s.k);
      let col = s.c;
      if (s.e != s.c) {
        const a = s.pts[0],
          b = s.pts[s.pts.length - 1],
          d = x => round(x * 10) / 10;
        if (hypot(a.x - b.x, a.y - b.y) > 1) {
          col = `url(#g${++id})`;
          o.push(
            `<linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${d(a.x)}" y1="${d(a.y)}" x2="${d(b.x)}" y2="${d(b.y)}"><stop stop-color="${s.c}"/><stop offset="1" stop-color="${s.e}"/></linearGradient>`,
          );
        }
      }
      put(s, w, 1.1, col);
      if (s.pr && s.pr.L.length)
        o.push(
          `<path fill="${s.pr.c}" d="${s.pr.L.map(Q => 'M' + Q.map(p => p.map(x => round(x * 10) / 10).join(' ')).join('L') + 'Z').join('')}"/>`,
        );
    }
    return `<g>${o.join('')}</g>`;
  }

  const P = {
    bands,
    sparse,
    sheet,
    spot,
    strip,
    paintBands,
    svgBands,
    spread,
    space,
    view,
    paintSpace,
    svgSpace,
    blend,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = P;
  else root.Paint = P;
})(typeof globalThis != 'undefined' ? globalThis : this);
