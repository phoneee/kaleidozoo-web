/* What a shape does to a pattern. Cutting is the last resort; there are three better ways.
   fit     every figure stays whole: it moves inwards or shrinks until it lies inside, and each piece of the shape has its own middle
   follow  the pattern runs along the edge: across becomes 'how far round', down becomes 'how deep inside'
   rise    the pattern covers the page and the shape lifts it, like a hand under a cloth */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI } = Math,
    clamp = G.clamp,
    TAU = 2 * PI;
  const mean = P => {
      let x = 0,
        y = 0;
      for (const p of P) {
        x += p[0];
        y += p[1];
      }
      return [x / P.length, y / P.length];
    },
    bend = (i, f) =>
      i.P
        ? { ...i, P: i.P.map(P => P.map(f)), m: undefined, l: undefined }
        : { ...i, L: i.L.map(f), m: undefined, l: undefined },
    first = i => (i.P ? i.P[0] : i.L);
  const fine = (P, s, shut) => {
      const O = [];
      for (let i = 0; i < P.length - (shut ? 0 : 1); i++) {
        const a = P[i],
          b = P[(i + 1) % P.length],
          n = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / s));
        for (let k = 0; k < n; k++) O.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
      if (!shut) O.push(P[P.length - 1]);
      return O;
    },
    finer = (i, s) => (i.P ? { ...i, P: i.P.map(P => fine(P, s, true)) } : { ...i, L: fine(i.L, s, i.closed) });
  function pieces(R) {
    // each piece of the shape with its deepest place
    return G.parts(R)
      .map(p => {
        const b = G.boxOf([p.P]);
        let best = [0, 0, -1];
        const s = max(3, (b[2] - b[0]) / 40);
        for (let y = b[1]; y < b[3]; y += s)
          for (let x = b[0]; x < b[2]; x += s) {
            const d = R.d(x, y) - 0.02 * hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2);
            if (d > best[2] && G.within(p.P, x, y)) best = [x, y, d];
          }
        return { P: p.P, box: b, mid: best };
      })
      .filter(p => p.mid[2] > 1);
  }
  const slope = (R, x, y) => {
    const a = R.d(x + 2, y) - R.d(x - 2, y),
      b = R.d(x, y + 2) - R.d(x, y - 2),
      l = hypot(a, b) || 1;
    return [a / l, b / l];
  };
  function whole(L, R, m = 1.4) {
    // L: figures that belong together. The same figures, moved and shrunk until they lie inside, or null
    const Q = L.filter(i => !(i.L && !i.closed && i.L.length > 40)),
      pts = Q.flatMap(i => (i.P ? i.P[0] : i.L));
    if (!pts.length) return L;
    const c = mean(pts),
      w = max(0, ...Q.map(i => i.w || 0)) / 2,
      st = max(1, floor(pts.length / 150)),
      T = pts.filter((_, i) => i % st == 0),
      low = (f, x, y) => {
        let d = 1e9;
        for (const p of T) {
          d = min(d, R.d(x + (p[0] - c[0]) * f, y + (p[1] - c[1]) * f));
          if (d < m + w * f) return d;
        }
        return d;
      };
    if (low(1, c[0], c[1]) >= m + w) return L;
    const r = max(...T.map(p => hypot(p[0] - c[0], p[1] - c[1]))),
      d0 = R.d(c[0], c[1]);
    if (d0 < -0.45 * r) return null;
    const g = slope(R, c[0], c[1]);
    for (const f of [0.92, 0.82, 0.72, 0.62, 0.52, 0.43, 0.35, 0.28])
      for (const s of [0, 0.35, 0.7, 1]) {
        const x = c[0] + g[0] * r * (1 - f) * s * 1.1,
          y = c[1] + g[1] * r * (1 - f) * s * 1.1;
        if (low(f, x, y) >= m + w * f)
          return L.map(i => ({
            ...bend(i, p => [x + (p[0] - c[0]) * f, y + (p[1] - c[1]) * f]),
            ...(i.w ? { w: i.w * f } : {}),
          }));
      }
    return null;
  }
  const inner = (i, R) => {
    const O = [];
    let run = [];
    const P = fine(i.L, 4, i.closed),
      m = 1 + i.w / 2;
    for (const p of P) {
      if (R.d(...p) > m) run.push(p);
      else {
        if (run.length > 2) O.push(run);
        run = [];
      }
    }
    if (run.length > 2) O.push(run);
    return O.map(L => ({ ...i, L, closed: false, l: undefined }));
  };
  function together(L) {
    const M = new Map();
    let n = 0;
    for (const i of L) {
      const k = i.g == null ? 'x' + n++ : i.g;
      if (!M.has(k)) M.set(k, []);
      M.get(k).push(i);
    }
    return [...M.values()];
  }
  function fit(l, R, most = 26000) {
    // l: a layer { a, b, items, turn, tones } or { items }
    const out = [],
      b0 = R.box,
      far = hypot(b0[2] - b0[0], b0[3] - b0[1]) / 2,
      mid0 = [(b0[0] + b0[2]) / 2, (b0[1] + b0[3]) / 2],
      add = L => {
        const single = L.length == 1 && L[0].L && !L[0].closed ? inner(L[0], R) : null,
          W = single || whole(L, R);
        if (!W) return;
        const c = mean(first(W[0] || L[0])),
          o = hypot(c[0] - mid0[0], c[1] - mid0[1]) / far;
        for (const i of W) out.push({ ...i, o });
      };
    if (!l.a) {
      for (const L of together(l.items)) add(L);
      return out;
    }
    const { a, b } = l,
      D = a[0] * b[1] - a[1] * b[0],
      g = ((l.turn || 0) * PI) / 180,
      c = cos(g),
      s = sin(g),
      I = G.boxOf(l.items.map(first)),
      e = hypot(I[2] - I[0], I[3] - I[1]) / 2 + 2,
      Gs = together(ranked(l));
    for (const p of pieces(R)) {
      const [mx, my] = p.mid,
        C = [
          [p.box[0], p.box[1]],
          [p.box[2], p.box[1]],
          [p.box[2], p.box[3]],
          [p.box[0], p.box[3]],
        ].map(([x, y]) => {
          x -= mx;
          y -= my;
          const u = x * c + y * s,
            v = -x * s + y * c;
          return [(u * b[1] - v * b[0]) / D, (a[0] * v - a[1] * u) / D];
        }),
        k = ceil(e / min(abs(D) / hypot(...a), abs(D) / hypot(...b))) + 1,
        u0 = floor(min(...C.map(q => q[0]))) - k,
        u1 = ceil(max(...C.map(q => q[0]))) + k,
        v0 = floor(min(...C.map(q => q[1]))) - k,
        v1 = ceil(max(...C.map(q => q[1]))) + k;
      for (let j = v0; j <= v1; j++)
        for (let i = u0; i <= u1; i++) {
          const x = i * a[0] + j * b[0],
            y = i * a[1] + j * b[1],
            put = q => [mx + (q[0] + x) * c - (q[1] + y) * s, my + (q[0] + x) * s + (q[1] + y) * c],
            z = put([(I[0] + I[2]) / 2, (I[1] + I[3]) / 2]);
          if (
            z[0] + e < p.box[0] ||
            z[0] - e > p.box[2] ||
            z[1] + e < p.box[1] ||
            z[1] - e > p.box[3] ||
            out.length > most
          )
            continue;
          const tone = l.tones ? (((i + 2 * j) % l.tones) + l.tones) % l.tones : 0;
          for (const L of Gs) {
            const q = put(mean(first(L[0])));
            if (R.d(...q) < -e || !G.within(p.P, ...q)) continue;
            add(L.map(i => ({ ...bend(i, put), c: i.c > 0 ? i.c + tone : i.c })));
          }
        }
    }
    return order(out, l);
  }
  // the page paints one colour after another, in the order in which a tile first uses them, and lines last
  const ranked = l => {
    const M = new Map(),
      key = i => (i.P ? 'f' : 's' + i.w.toFixed(2) + (i.butt ? 'b' : '')) + i.c + (i.a || '');
    for (const i of l.items) if (!M.has(key(i))) M.set(key(i), M.size + (i.P ? 0 : 1e4));
    return l.items.map(i => ({ ...i, rank: M.get(key(i)) }));
  };
  const order = (L, l) => {
    // a colour that lies on a figure of the ground must not be covered by it: then a shape is painted as the page is
    const under = l.items.findIndex(i => i.P && !i.c);
    if (under >= 0 && l.items.some((i, n) => n > under && i.P && i.c > 0))
      return l.over ? L : L.sort((p, q) => p.rank - q.rank); // tiles that lie over one another stay in rows
    const A = L.filter(i => i.P && i.c > 0),
      B = L.filter(i => !(i.P && i.c > 0));
    return L.some(i => i.over) ? L : [...A, ...B];
  };
  function rails(R) {
    // the edges as even walks with a direction inwards, corners eased
    return R.rings
      .map(P => {
        const s = 2.5,
          L = [];
        let t = 0;
        const F = [0];
        for (let i = 0; i < P.length; i++) {
          const a = P[i],
            b = P[(i + 1) % P.length];
          F.push(F[i] + hypot(b[0] - a[0], b[1] - a[1]));
        }
        const T = F[P.length],
          n = round(T / s);
        if (n < 12) return null;
        for (let i = 0, j = 0; i < n; i++) {
          t = (T * i) / n;
          while (F[j + 1] < t) j++;
          const a = P[j],
            b = P[(j + 1) % P.length],
            f = (t - F[j]) / (F[j + 1] - F[j] || 1);
          L.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
        }
        let N = L.map((p, i) => {
          const a = L[(i + n - 2) % n],
            b = L[(i + 2) % n],
            l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        });
        for (let k = 0; k < 5; k++)
          N = N.map((v, i) => {
            const a = N[(i + n - 1) % n],
              b = N[(i + 1) % n],
              x = a[0] + 2 * v[0] + b[0],
              y = a[1] + 2 * v[1] + b[1],
              l = hypot(x, y) || 1;
            return [x / l, y / l];
          });
        let vote = 0;
        for (let i = 0; i < n; i += 3)
          vote +=
            R.d(L[i][0] + N[i][0] * 3, L[i][1] + N[i][1] * 3) > R.d(L[i][0] - N[i][0] * 3, L[i][1] - N[i][1] * 3)
              ? 1
              : -1;
        if (vote < 0) N = N.map(v => [-v[0], -v[1]]);
        return {
          T,
          n,
          at(u, v) {
            const f = ((((u / T) % 1) + 1) % 1) * n,
              i = floor(f) % n,
              j = (i + 1) % n,
              k = f - floor(f);
            const x = N[i][0] * (1 - k) + N[j][0] * k,
              y = N[i][1] * (1 - k) + N[j][1] * k,
              l = hypot(x, y) || 1;
            return [L[i][0] * (1 - k) + L[j][0] * k + (x / l) * v, L[i][1] * (1 - k) + L[j][1] * k + (y / l) * v];
          },
        };
      })
      .filter(Boolean);
  }
  function upright({ a, b }) {
    const g = atan2(a[1], a[0]),
      c = cos(g),
      s = sin(g),
      w = hypot(...a),
      x = b[0] * c + b[1] * s,
      y = b[1] * c - b[0] * s;
    let best = null;
    for (let j = 1; j <= 12; j++) {
      const e = abs((j * x) / w - round((j * x) / w));
      if (!best || e < best.e - 0.004) best = { j, e };
      if (e < 0.004) break;
    }
    return { w, h: abs(best.j * y), n: best.j, x, y, g };
  }
  function follow(l, R, most = 22000) {
    const U = upright(l),
      c = cos(-U.g),
      s = sin(-U.g),
      out = [],
      Gs = together(
        ranked(l).map(i => bend(finer(i, max(3, U.w / 14)), p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c])),
      ),
      deep = G.depth(R),
      b0 = R.box,
      far = hypot(b0[2] - b0[0], b0[3] - b0[1]) / 2,
      m0 = [(b0[0] + b0[2]) / 2, (b0[1] + b0[3]) / 2];
    const I = G.boxOf(Gs.flat().map(first));
    for (const W of rails(R)) {
      const n = max(1, round(W.T / U.w)),
        k = W.T / n / U.w;
      if (k > 2.2 || k < 0.4) continue;
      for (let j = -ceil(I[3] / abs(U.y)) - 1; j * abs(U.y) * k < deep + I[3] * k + abs(U.y) * k; j++)
        for (let i = 0; i < n; i++) {
          const x = i * U.w + ((j * U.x * Math.sign(U.y)) % U.w),
            y = j * abs(U.y),
            tone = l.tones ? (((i + 2 * j) % l.tones) + l.tones) % l.tones : 0;
          if (out.length > most) return order(out, l);
          for (const L of Gs) {
            const P0 = L.flatMap(i => (i.P ? i.P[0] : i.L)).map(p => [(p[0] + x) * k, (p[1] + y) * k]),
              m = mean(P0),
              w = (max(0, ...L.map(i => i.w || 0)) * k) / 2;
            if (m[1] < 0 || m[1] > deep) continue;
            const st = max(1, floor(P0.length / 40));
            let F = 0;
            const Z = W.at(...m);
            for (const f of [1, 0.88, 0.76, 0.64, 0.54]) {
              let ok = true;
              for (let q = 0; q < P0.length && ok; q += st) {
                const u = m[0] + (P0[q][0] - m[0]) * f,
                  v = m[1] + (P0[q][1] - m[1]) * f;
                if (v < 1.2 + w * f) ok = false;
                else {
                  const p = W.at(u, v);
                  if (R.d(...p) < v * 0.93 - 1.2) ok = false;
                  else {
                    const a = hypot(p[0] - Z[0], p[1] - Z[1]),
                      b = hypot(u - m[0], v - m[1]);
                    if (b > 2 && (a > 1.45 * b || a < 0.5 * b)) ok = false;
                  }
                }
              }
              if (ok) {
                F = f;
                break;
              }
            }
            if (!F) continue;
            const z = W.at(...m),
              o = hypot(z[0] - m0[0], z[1] - m0[1]) / far;
            for (const i of L)
              out.push({
                ...bend(i, p => W.at(m[0] + ((p[0] + x) * k - m[0]) * F, m[1] + ((p[1] + y) * k - m[1]) * F)),
                ...(i.w ? { w: i.w * k * F } : {}),
                c: i.c > 0 ? i.c + tone : i.c,
                o,
              });
          }
        }
    }
    return order(out, l);
  }
  function rise(L, R, q = {}) {
    // L: figures all over the page; the shape under them pushes them up and towards the eye
    const T = min(26, max(7, G.depth(R) * 0.8)),
      H = (q.lift || 1) * min(30, T * 1.1),
      h = (x, y) => {
        const d = R.d(x, y);
        if (d < -30) return 0;
        const t = clamp((d + T * 0.25) / (T * 1.25), 0, 1);
        return t * t * (3 - 2 * t);
      };
    return L.map(i => {
      const j = finer(i, 5);
      return {
        ...bend(j, p => {
          const z = h(p[0], p[1]);
          return [p[0] + z * H * 0.35, p[1] - z * H];
        }),
      };
    });
  }
  function cord(knot, put, w, gap, c = 1) {
    // a finished knot, its strands laid through `put`; pieces where put gives nothing are left out
    const line = P => {
        const O = [];
        let run = [];
        for (const p of P) {
          const q = put(p);
          if (q) run.push(q);
          else {
            if (run.length > 1) O.push(run);
            run = [];
          }
        }
        if (run.length > 1) O.push(run);
        return O;
      },
      items = [],
      over = [];
    knot.strands.forEach((s, i) => {
      for (const L of line(s.open ? s.pts : [...s.pts, s.pts[0]])) items.push({ L, w, c: c + i, k: 1 });
    });
    for (const x of knot.crossings) {
      const s = knot.strands[x.over.k],
        h = (w * 0.5 + gap) / max(0.45, x.sin || 1) / (knot.scale_ || 1) + 1,
        P = [];
      for (let i = 0; i < s.pts.length; i++) {
        let d = abs(s.cum[i] - x.over.s);
        if (!s.open) d = min(d, s.len - d);
        if (d <= h * 1.25) P.push([s.cum[i] - x.over.s, s.pts[i]]);
      }
      P.sort((a, b) => a[0] - b[0]);
      if (P.length < 2 || P[P.length - 1][0] - P[0][0] > h * 4) continue;
      for (const L of line(P.map(p => p[1])))
        over.push({ L, w: w + 2 * gap, c: 0, butt: true }, { L, w, c: c + x.over.k, butt: true });
    }
    return [...items, ...over];
  }
  function circles(R, least = 0.3, most = 90) {
    // the largest circle that fits, then the next largest, and so on
    const b = R.box,
      s = max(2.2, hypot(b[2] - b[0], b[3] - b[1]) / 170),
      P = [];
    for (let y = b[1]; y < b[3]; y += s)
      for (let x = b[0]; x < b[2]; x += s) {
        const d = R.d(x, y);
        if (d > 5) P.push([x, y, d]);
      }
    const O = [];
    let top = 0;
    while (O.length < most) {
      let m = null;
      for (const p of P) if (!m || p[2] > m[2]) m = p;
      if (!m || m[2] < max(5, top * least)) break;
      top = top || m[2];
      const c = [m[0], m[1], m[2] * 0.97];
      O.push(c);
      for (const p of P) p[2] = min(p[2], hypot(p[0] - c[0], p[1] - c[1]) - c[2]);
    }
    return O;
  }
  const O = { cord, circles, fit, follow, rise, pieces, rails, whole, together, finer, bend, upright };
  if (node) module.exports = O;
  else root.Lead = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
