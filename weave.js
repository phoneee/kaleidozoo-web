/* A knot that grows out of its shape.
   1. The shape is divided into cells. A cell is as large as the shape is wide there, so a thin limb gets one row of cells and a wide body gets many.
      The cells are squares that turn with the edge, or honeycombs (a centroidal Voronoi diagram, on a raster).
   2. Two cells that share a wall get one crossing on the middle of that wall.
   3. Inside every cell the strands run from crossing to crossing, round the cell. No strand leaves its cell except through a crossing,
      so two strands can never touch anywhere else, whatever the shape is.
   weave(R, q) -> { items, strands, crossings, cells, ... } */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region,
    FA = node ? require('./fair.js') : root.Fair;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI } = Math,
    TAU = 2 * PI,
    clamp = G.clamp;
  const dice = s => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------- how wide the shape is, everywhere ---------- */
  function raster(R, st) {
    const b = R.box,
      w = ceil((b[2] - b[0]) / st) + 2,
      h = ceil((b[3] - b[1]) / st) + 2,
      D = new Float32Array(w * h),
      x0 = b[0] - st / 2,
      y0 = b[1] - st / 2;
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) D[k] = R.d(x0 + i * st, y0 + j * st);
    return { w, h, D, x0, y0, st, x: i => x0 + i * st, y: j => y0 + j * st };
  }
  function widths(g) {
    // twice the largest circle that covers a place and lies inside the shape
    const { w, h, D, st } = g,
      T = new Float32Array(w * h),
      L = [];
    for (let k = 0; k < D.length; k++)
      if (D[k] > 0) {
        T[k] = D[k];
        const i = k % w,
          j = floor(k / w);
        let top = true;
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const u = i + a,
            v = j + b;
          if (u >= 0 && v >= 0 && u < w && v < h && D[v * w + u] > D[k] + 0.2 * st) top = false;
        }
        if (top || D[k] < 1.5 * st) L.push(k);
      }
    L.sort((a, b) => D[b] - D[a]);
    for (const k of L) {
      if (T[k] > D[k] * 1.04) {
        if (T[k] > D[k] * 1.25) {
          /* covered by a larger circle: its rim may still reach new places */
        }
      }
      const r = D[k] / st,
        i = k % w,
        j = floor(k / w),
        q = ceil(r);
      for (let v = max(0, j - q); v <= min(h - 1, j + q); v++)
        for (let u = max(0, i - q); u <= min(w - 1, i + q); u++)
          if ((u - i) ** 2 + (v - j) ** 2 <= (r + 0.7) ** 2) {
            const z = v * w + u;
            if (D[z] > 0 && T[z] < D[k]) T[z] = D[k];
          }
    }
    for (let k = 0; k < T.length; k++) T[k] *= 2;
    return T;
  }
  function along(g, turn) {
    // the direction of the nearest edge, smoothed; four-fold, so a corner is no contradiction
    const { w, h, D } = g,
      A = new Float32Array(w * h),
      B = new Float32Array(w * h),
      W = new Float32Array(w * h);
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        if (D[k] <= 0) continue;
        const a = D[k + 1] - D[k - 1],
          b = D[k + w] - D[k - w],
          l = hypot(a, b);
        if (l < 1e-6) continue;
        const t = 4 * atan2(b, a),
          z = 1 / (1 + D[k] / (3 * g.st));
        A[k] = z * cos(t);
        B[k] = z * sin(t);
        W[k] = z;
      }
    for (let n = 0; n < 14; n++)
      for (const F of [A, B]) {
        const S = F.slice();
        for (let j = 1; j < h - 1; j++)
          for (let i = 1; i < w - 1; i++) {
            const k = j * w + i;
            if (D[k] > 0) F[k] = 0.4 * S[k] + 0.15 * (S[k + 1] + S[k - 1] + S[k + w] + S[k - w]);
          }
      }
    return k => atan2(B[k], A[k]) / 4 + turn;
  }

  /* ---------- the mirrors of a shape ---------- */
  function mirrors(g) {
    // every separate piece of the shape with the upright and the level mirror that it has, if any.
    // -> { of: piece of every place, P: [{ x, y }] } where x is twice the place of the upright mirror, or null
    const { w, h, D } = g,
      of = new Int32Array(w * h).fill(-1),
      P = [];
    for (let k0 = 0; k0 < of.length; k0++) {
      if (D[k0] <= 0 || of[k0] >= 0) continue;
      const Q = [k0],
        id = P.length;
      of[k0] = id;
      for (let t = 0; t < Q.length; t++) {
        const k = Q[t],
          i = k % w;
        for (const e of [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w])
          if (e >= 0 && e < of.length && D[e] > 0 && of[e] < 0) {
            of[e] = id;
            Q.push(e);
          }
      }
      let sx = 0,
        sy = 0;
      for (const k of Q) {
        sx += k % w;
        sy += floor(k / w);
      }
      const best = level => {
        const c = round((2 * (level ? sy : sx)) / Q.length);
        let top = [0, null];
        for (let m = c - 5; m <= c + 5; m++) {
          let same = 0;
          for (const k of Q) {
            const i = level ? k % w : m - (k % w),
              j = level ? m - floor(k / w) : floor(k / w);
            if (i >= 0 && j >= 0 && i < w && j < h && of[j * w + i] == id) same++;
          }
          const v = same / (2 * Q.length - same);
          if (v > top[0]) top = [v, m];
        }
        return top[0] > (Q.length > 900 ? 0.93 : 0.9) ? top[1] : null;
      };
      P.push(Q.length > 60 ? { x: best(false), y: best(true) } : { x: null, y: null });
    }
    return { of, P };
  }

  /* ---------- cells ---------- */
  function cells(R, q) {
    // q: { size, seed, kind: 'sq' | 'dia' | 'tri', steps }
    const st = clamp(q.size / 9, 1.5, 4),
      g = raster(R, st),
      { w, h, D } = g,
      N = w * h,
      T = widths(g),
      r = dice(q.seed || 1),
      H = new Float32Array(N);
    let all = 0;
    const cum = [],
      idx = [];
    for (let k = 0; k < N; k++) {
      if (D[k] <= 0) continue;
      const n = max(1, round(T[k] / q.size)),
        s = clamp(T[k] / n, max(6, 0.3 * q.size), 1.45 * q.size);
      H[k] = s;
    }
    for (let n = 0; n < 5; n++) {
      const S = H.slice();
      for (let j = 1; j < h - 1; j++)
        for (let i = 1; i < w - 1; i++) {
          const k = j * w + i;
          if (!S[k]) continue;
          let a = S[k],
            c = 1;
          for (const e of [k + 1, k - 1, k + w, k - w])
            if (S[e]) {
              a += S[e];
              c++;
            }
          H[k] = a / c;
        }
    }
    const MI = mirrors(g),
      flip = (m, a, p) => [a & 1 ? m.x - p[0] : p[0], a & 2 ? m.y - p[1] : p[1]],
      ways = m => (m.x != null && m.y != null ? [0, 1, 2, 3] : m.x != null ? [0, 1] : m.y != null ? [0, 2] : [0]),
      home = k => {
        // the place that decides for this one, and the mirrors that lead there
        const m = MI.P[MI.of[k]];
        let i = k % w,
          j = floor(k / w),
          a = 0;
        if (m && m.x != null && 2 * i > m.x) {
          i = m.x - i;
          a |= 1;
        }
        if (m && m.y != null && 2 * j > m.y) {
          j = m.y - j;
          a |= 2;
        }
        const e = j * w + i;
        return a && i >= 0 && j >= 0 && MI.of[e] == MI.of[k] ? [e, a] : [k, 0];
      };
    for (let k = 0; k < N; k++)
      if (D[k] > 0) {
        const [e, a] = home(k);
        if (a) H[k] = H[e];
      }
    const ang = q.kind == 'tri' ? () => 0 : along(g, q.kind == 'dia' ? PI / 4 : 0),
      Z = [],
      taken = new Uint8Array(N),
      order = [];
    for (let k = 0; k < N; k++) if (D[k] > 0) order.push(k);
    order.sort((a, b) => D[b] - D[a] || a - b);
    for (let i = 0; i < order.length; i++) {
      const j = min(order.length - 1, i + floor(r() * 24)),
        t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    const fam = []; // for every cell: [its first copy, the mirrors between them]
    const put = (k, f) => {
      // a cell comes with its reflections; one that lies nearly on a mirror sits down on it
      const m = MI.P[MI.of[k]],
        p = [k % w, floor(k / w)],
        near = (0.42 * H[k]) / st;
      if (m && m.x != null && abs(2 * p[0] - m.x) < 2 * near) p[0] = m.x / 2;
      if (m && m.y != null && abs(2 * p[1] - m.y) < 2 * near) p[1] = m.y / 2;
      const first = Z.length;
      for (const a of m ? ways(m) : [0]) {
        const z = flip(m, a, p);
        let old = false;
        for (let n = first; n < Z.length; n++) if (hypot(Z[n][0] - z[0], Z[n][1] - z[1]) < 0.01) old = true;
        if (old) continue;
        Z.push(z);
        fam.push([first, a, m]);
        block(...z.map(round), H[k] * f);
      }
    };
    const block = (i, j, s) => {
      const e = ceil(s / st);
      for (let v = max(0, j - e); v <= min(h - 1, j + e); v++)
        for (let u = max(0, i - e); u <= min(w - 1, i + e); u++)
          if (hypot(u - i, v - j) * st <= s) taken[v * w + u] = 1;
    };
    for (const k of order) if (!taken[k] && D[k] >= 0.32 * min(H[k], T[k])) put(k, 0.84);
    for (const k of order) if (!taken[k]) put(k, 0.84);
    const lab = new Int32Array(N),
      E = new Float32Array(N),
      n = Z.length;
    let P = Z,
      S = [];
    for (let t = 0; t <= (q.steps || 16); t++) {
      // every seed takes the places nearest to it, then moves to their middle
      lab.fill(-1);
      E.fill(1e9);
      S = P.map(([i, j]) => {
        const k = clamp(round(j), 0, h - 1) * w + clamp(round(i), 0, w - 1),
          a = ang(k);
        return [H[k] || q.size, cos(a), sin(a)];
      });
      fam.forEach(([f, a, m], n) => {
        // reflections turn the other way; on a mirror a square stands straight or on its corner
        if (a) S[n] = [S[f][0], S[f][1], (a == 1) != (a == 2) ? -S[f][2] : S[f][2]];
        else if (m && ((m.x != null && 2 * P[n][0] == m.x) || (m.y != null && 2 * P[n][1] == m.y))) {
          const t = atan2(S[n][2], S[n][1]),
            u = (round(t / (PI / 4)) * PI) / 4;
          S[n] = [S[n][0], cos(u), sin(u)];
        }
      });
      P.forEach(([x, y], n) => {
        const [s, c, z] = S[n],
          e = ceil((1.75 * s) / st);
        for (let j = max(0, floor(y - e)); j <= min(h - 1, y + e); j++)
          for (let i = max(0, floor(x - e)); i <= min(w - 1, x + e); i++) {
            const k = j * w + i;
            if (D[k] <= 0) continue;
            const dx = i - x,
              dy = j - y;
            let d;
            if (q.kind == 'tri') d = hypot(dx, dy);
            else {
              const u = abs(dx * c + dy * z),
                v = abs(dy * c - dx * z);
              d = 0.72 * max(u, v) + 0.28 * (u + v) * 0.72;
            }
            d /= s;
            if (d < E[k]) {
              E[k] = d;
              lab[k] = n;
            }
          }
      });
      if (t == (q.steps || 16)) break;
      const M = P.map(() => [0, 0, 0]);
      for (let k = 0; k < N; k++)
        if (lab[k] >= 0) {
          const n = lab[k],
            [f, a, m] = fam[n],
            z = a ? flip(m, a, [k % w, floor(k / w)]) : [k % w, floor(k / w)],
            o = M[f];
          o[0] += z[0];
          o[1] += z[1];
          o[2]++;
        }
      P = P.map((p, n) => {
        const [f, a, m] = fam[n],
          o = M[f];
        if (!o[2]) return p;
        const z = [o[0] / o[2], o[1] / o[2]];
        if (m && m.x != null && 2 * P[f][0] == m.x) z[0] = m.x / 2;
        if (m && m.y != null && 2 * P[f][1] == m.y) z[1] = m.y / 2;
        return a ? flip(m, a, z) : z;
      });
    }
    {
      // one side decides for the other
      const twin = (n, a) => {
        const m = fam[n][2],
          z = flip(m, a, P[n]);
        let b = n,
          e = 1e9;
        for (let i = fam[n][0]; i < P.length && fam[i][0] == fam[n][0]; i++) {
          const d = hypot(P[i][0] - z[0], P[i][1] - z[1]);
          if (d < e) {
            e = d;
            b = i;
          }
        }
        return b;
      };
      const memo = new Map();
      for (let k = 0; k < N; k++) {
        if (D[k] <= 0) continue;
        const [e, a] = home(k);
        if (!a || lab[e] < 0 || !fam[lab[e]][2]) continue;
        const c = lab[e] * 4 + a;
        if (!memo.has(c)) memo.set(c, twin(lab[e], a));
        lab[k] = memo.get(c);
      }
    }
    whole(g, lab, n, H);
    return { g, lab, n, H, T };
  }
  function whole(g, lab, n, H) {
    // a cell is one piece; crumbs go to the neighbour they touch most
    const { w, h, D } = g,
      N = w * h,
      seen = new Int32Array(N).fill(-1),
      parts = [];
    for (let k = 0; k < N; k++) {
      if (D[k] <= 0 || seen[k] >= 0) continue;
      const l = lab[k],
        id = parts.length,
        Q = [k];
      seen[k] = id;
      for (let t = 0; t < Q.length; t++) {
        const c = Q[t],
          x = c % w;
        for (const e of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w])
          if (e >= 0 && e < N && D[e] > 0 && seen[e] < 0 && lab[e] == l) {
            seen[e] = id;
            Q.push(e);
          }
      }
      parts.push({ l, Q });
    }
    const best = new Array(n).fill(-1);
    parts.forEach((p, i) => {
      if (p.l >= 0 && (best[p.l] < 0 || parts[best[p.l]].Q.length < p.Q.length)) best[p.l] = i;
    });
    let next = n;
    for (let round_ = 0; round_ < 3; round_++)
      parts.forEach((p, i) => {
        if (!p.Q.length || (p.l >= 0 && best[p.l] == i && p.Q.length * g.st * g.st > 0.12 * H[p.Q[0]] ** 2)) return;
        const C = new Map();
        for (const c of p.Q) {
          const x = c % w;
          for (const e of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w])
            if (e >= 0 && e < N && D[e] > 0 && seen[e] != i) C.set(seen[e], (C.get(seen[e]) || 0) + 1);
        }
        let to = -1,
          m = 0;
        for (const [a, b] of C)
          if (b > m && parts[a].Q.length) {
            m = b;
            to = a;
          }
        if (to < 0) return;
        for (const c of p.Q) seen[c] = to;
        for (const c of p.Q) parts[to].Q.push(c);
        p.Q = [];
      });
    let id = 0;
    for (const p of parts)
      if (p.Q.length) {
        for (const c of p.Q) lab[c] = id;
        id++;
      }
    g.count = id;
  }
  function walls(C) {
    // which cells touch, where, and how long the wall between them is
    const { g, lab, H } = C,
      { w, h, D } = g,
      n = g.count,
      V = Array.from({ length: n }, () => ({ x: 0, y: 0, a: 0, e: [] })),
      B = new Map();
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (D[k] <= 0) continue;
        const l = lab[k],
          v = V[l];
        v.x += i;
        v.y += j;
        v.a++;
        for (const [e, u, z] of [
          [k + 1, i + 0.5, j],
          [k + w, i, j + 0.5],
        ]) {
          if ((e == k + 1 && i + 1 >= w) || (j + 1 >= h && e == k + w) || D[e] <= 0 || lab[e] == l) continue;
          const m = lab[e],
            key = min(l, m) * 65536 + max(l, m);
          if (!B.has(key)) B.set(key, []);
          B.get(key).push([u, z]);
        }
      }
    for (const v of V) {
      v.x /= v.a;
      v.y /= v.a;
    }
    const L = [];
    for (const [key, Q] of B) {
      const a = floor(key / 65536),
        b = key % 65536,
        left = Q.slice();
      while (left.length) {
        const c = [left.pop()];
        for (let t = 0; t < c.length; t++)
          for (let i = left.length - 1; i >= 0; i--)
            if (abs(left[i][0] - c[t][0]) <= 1.6 && abs(left[i][1] - c[t][1]) <= 1.6) c.push(...left.splice(i, 1));
        let x = 0,
          y = 0;
        for (const p of c) {
          x += p[0];
          y += p[1];
        }
        x /= c.length;
        y /= c.length;
        let f = c[0],
          e = 1e9;
        for (const p of c) {
          const d = hypot(p[0] - x, p[1] - y);
          if (d < e) {
            e = d;
            f = p;
          }
        }
        let far = 0;
        for (const p of c) far = max(far, hypot(p[0] - f[0], p[1] - f[1]));
        L.push({ a, b, x: f[0], y: f[1], len: 2 * far + 1 });
      }
    }
    return { V, L };
  }

  /* ---------- strands ---------- */
  function weave(R, q) {
    // q: { size, seed, kind, w: 0..1, gap, open: 0..1, single, maze, cuts: [[x, y, s]] }, s as in spots below
    const C = q.cells || cells(R, q),
      { g, lab } = C,
      { w, h, D, st } = g,
      { V, L } = walls(C),
      r = dice((q.seed || 1) * 31 + 5),
      size = k => C.H[k] / st,
      at = (x, y) => clamp(round(y), 0, h - 1) * w + clamp(round(x), 0, w - 1);
    if (!V.length) return { items: [], strands: 0, crossings: 0, cells: 0 };
    let X = L.map(l => ({ ...l, s: size(at(l.x, l.y)) || 4 })).filter(
      l => l.len >= (q.kind == 'tri' ? 0.3 : 0.42) * l.s,
    );
    {
      const deg = new Uint16Array(V.length);
      for (const x of X) {
        deg[x.a]++;
        deg[x.b]++;
      }
      const up = V.map((_, i) => i),
        top = i => (up[i] == i ? i : (up[i] = top(up[i])));
      for (const x of X) up[top(x.a)] = top(x.b);
      for (const l of L.slice().sort((a, b) => b.len - a.len))
        if (top(l.a) != top(l.b) && l.len > 1.5) {
          up[top(l.a)] = top(l.b);
          X.push({ ...l, s: size(at(l.x, l.y)) || 4 });
        }
    } // what belongs together stays together
    if (q.maze) {
      const up = V.map((_, i) => i),
        top = i => (up[i] == i ? i : (up[i] = top(up[i]))),
        O = X.map(x => [r() * (q.maze == 2 ? 0.15 : 1) + abs(x.x - V[0].x) * 1e-4, x]).sort((a, b) => a[0] - b[0]);
      X = [];
      for (const [, x] of O)
        if (top(x.a) != top(x.b)) {
          up[top(x.a)] = top(x.b);
          X.push({ ...x, pass: true });
        }
    }
    X.forEach((x, i) => {
      x.i = i;
      x.on = true;
      const a = V[x.a],
        b = V[x.b];
      let ex = b.x - a.x,
        ey = b.y - a.y;
      const l = hypot(ex, ey) || 1;
      x.ex = ex / l;
      x.ey = ey / l;
      a.e.push([x, 1]);
      b.e.push([x, -1]);
    });
    for (const v of V) v.e.sort((p, q) => atan2(p[0].y - v.y, p[0].x - v.x) - atan2(q[0].y - v.y, q[0].x - v.x));
    // an end is { x: crossing, s: 1 in cell a or -1 in cell b, t: 1 on the left of the way out of the cell, -1 on the right }
    const key = (x, s, t) => x.i * 4 + (s > 0 ? 2 : 0) + (t > 0 ? 1 : 0),
      link = on => {
        const next = new Map(),
          arcs = [];
        V.forEach((v, n) => {
          const E = v.e.filter(e => on(e[0]));
          E.forEach(([x, s], i) => {
            const [y, z] = E[(i + 1) % E.length],
              a = key(x, s, 1),
              b = key(y, z, -1);
            next.set(a, b);
            next.set(b, a);
            arcs.push({ n, a, b, x, y, sx: s, sy: z, lone: E.length == 1 });
          });
        });
        return { next, arcs };
      };
    const through = (k, x) => (x.pass ? k ^ 2 ^ 1 : k ^ 2); // a crossing keeps left on the left as seen from each cell, so the strand changes sides; a passage does not
    const strands = lk => {
      const id = new Map();
      let n = 0;
      for (const k0 of lk.next.keys()) {
        if (id.has(k0)) continue;
        let k = k0;
        while (!id.has(k)) {
          id.set(k, n);
          const m = lk.next.get(k);
          id.set(m, n);
          k = through(m, X[m >> 2]);
        }
        n++;
      }
      return { id, n };
    };
    if (q.open && !q.maze)
      for (const x of X)
        if (r() < q.open * 0.55 && V[x.a].e.filter(e => e[0].on).length > 2 && V[x.b].e.filter(e => e[0].on).length > 2)
          x.on = false;
    if (q.fence) {
      const wp = v => [g.x0 + v.x * st, g.y0 + v.y * st];
      for (const x of X)
        if (
          q.fence(wp(V[x.a]), wp(V[x.b]), [g.x0 + x.x * st, g.y0 + x.y * st]) &&
          r() > 0.16 &&
          V[x.a].e.filter(e => e[0].on).length > 2 &&
          V[x.b].e.filter(e => e[0].on).length > 2
        )
          x.on = false;
    }
    if (q.cuts && q.cuts.length && !q.maze) {
      // crossings cut by hand. 0: crossed, 1: the two cells part, 2: they run together
      const set = (x, s) => {
          x.on = s != 1;
          x.pass = s == 2;
        },
        sound = () => {
          // a cell or a strand without any crossing would have nothing to hold it
          if (V.some(v => !v.e.some(e => e[0].on))) return false;
          const { next } = link(x => x.on),
            seen = new Set();
          for (const k0 of next.keys()) {
            let k = k0,
              held = seen.has(k0);
            while (!seen.has(k)) {
              const m = next.get(k);
              seen.add(k);
              seen.add(m);
              if (!X[m >> 2].pass) held = true;
              k = through(m, X[m >> 2]);
            }
            if (!held) return false;
          }
          return true;
        },
        todo = [];
      for (const [a, b, s] of q.cuts) {
        let x = null,
          d = 1e9;
        for (const y of X) {
          const e = hypot(g.x0 + y.x * st - a, g.y0 + y.y * st - b);
          if (e < d) {
            d = e;
            x = y;
          }
        }
        if (d < 0.4 * x.s * st) todo.push([x, s, x.on ? 0 : 1]);
      }
      for (const [x, s] of todo) set(x, s);
      if (!sound()) {
        for (const [x, , s] of todo.slice().reverse()) set(x, s);
        for (const [x, s] of todo) {
          const was = !x.on ? 1 : x.pass ? 2 : 0;
          set(x, s);
          if (!sound()) set(x, was);
        }
      }
      for (const [x] of todo) x.hand = true;
    }
    let lk = link(x => x.on),
      S = strands(lk);
    if (q.single && !q.maze) {
      const up = Array.from({ length: S.n }, (_, i) => i),
        top = i => (up[i] == i ? i : (up[i] = top(up[i])));
      for (const x of X.slice().sort(() => r() - 0.5)) {
        if (!x.on || x.hand || V[x.a].e.filter(e => e[0].on).length < 3 || V[x.b].e.filter(e => e[0].on).length < 3) continue;
        const a = top(S.id.get(key(x, 1, 1))),
          b = top(S.id.get(key(x, 1, -1)));
        if (a != b) {
          x.on = false;
          up[a] = b;
        }
      }
      lk = link(x => x.on);
      S = strands(lk);
    }
    // how much room there is at a crossing: half the way to the next one, and to the edge
    for (const v of V) {
      const E = v.e.filter(e => e[0].on);
      for (let i = 0; i < E.length; i++) {
        const x = E[i][0];
        x.room = min(x.room || 1e9, max(2.2, D[at(x.x, x.y)] / st) * 0.92);
        if (E.length > 1) {
          const y = E[(i + 1) % E.length][0],
            d = hypot(x.x - y.x, x.y - y.y) * 0.5;
          if (x != y) {
            x.room = min(x.room, d);
            y.room = min(y.room || 1e9, d);
          }
        } else x.room = min(x.room, x.s * 0.5);
      }
    }
    for (const x of X) x.room = min(x.room || x.s * 0.5, x.s * 0.52);
    const ray = (v, n, a) => {
        const c = cos(a),
          z = sin(a);
        let d = 0;
        while (d < 90) {
          const x = v.x + (d + 0.5) * c,
            y = v.y + (d + 0.5) * z,
            i = round(x),
            j = round(y);
          if (i < 0 || j < 0 || i >= w || j >= h || lab[j * w + i] != n || D[j * w + i] <= 0) break;
          d += 0.5;
        }
        return d;
      },
      wish = q.w == null ? 0.5 : clamp(q.w, 0, 1), // how wide a ribbon would like to be
      band = 0.34 + 0.5 * wish;
    const curve = (P, m) => {
      const O = [];
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[max(0, i - 1)],
          b = P[i],
          c = P[i + 1],
          d = P[min(P.length - 1, i + 2)];
        for (let k = 0; k < m; k++) {
          const t = k / m,
            u = t * t,
            v = u * t;
          O.push(
            [0, 1].map(
              j =>
                0.5 *
                (2 * b[j] +
                  (c[j] - a[j]) * t +
                  (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u +
                  (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v),
            ),
          );
        }
      }
      O.push(P[P.length - 1].slice(0, 2));
      return O;
    };
    const A = lk.arcs.map(z => {
      // one stretch of strand inside one cell
      const v = V[z.n],
        { x, y } = z,
        out = (c, s, t) => {
          const e = [c.ex * s, c.ey * s],
            n = [-e[1], e[0]];
          return [-e[0] * 0.707 + n[0] * t * 0.707, -e[1] * 0.707 + n[1] * t * 0.707];
        },
        t1 = x.pass ? [-x.ex * z.sx, -x.ey * z.sx] : out(x, z.sx, 1),
        t2 = y.pass ? [-y.ex * z.sy, -y.ey * z.sy] : out(y, z.sy, -1),
        side = (c, s, t) => {
          const f = c.pass ? c.room * 0.5 : 0;
          return [c.x - c.ey * s * t * f, c.y + c.ex * s * t * f];
        },
        p = side(x, z.sx, 1),
        e = side(y, z.sy, -1);
      let a = atan2(x.y - v.y, x.x - v.x),
        b = atan2(y.y - v.y, y.x - v.x);
      if (b <= a + 1e-6) b += TAU;
      const span = b - a,
        Q = [p];
      const reach = min(x.room, y.room) * 0.55;
      Q.push([p[0] + t1[0] * reach, p[1] + t1[1] * reach]);
      const n = span > 1.9 ? max(1, round(span / 0.72) - 1) : 0;
      for (let i = 1; i <= n; i++) {
        const g = a + (span * i) / (n + 1);
        let d = 1e9;
        for (const k of [-0.22, 0, 0.22]) d = min(d, ray(v, z.n, g + k));
        const f = d - min(d * 0.5, max(x.room, y.room) * band * 0.62 + 0.8);
        Q.push([v.x + f * cos(g), v.y + f * sin(g)]);
      }
      Q.push([e[0] + t2[0] * reach, e[1] + t2[1] * reach], e);
      let P = curve(Q, max(2, round(14 / (Q.length - 1))));
      P[0] = p;
      P[P.length - 1] = e;
      const m = P.length - 1;
      const W = P.map((c, i) => {
        const f = i / m,
          s = f * f * (3 - 2 * f),
          k = x.pass ? 0.52 : 1;
        let u = 2 * band * k * (x.room * (1 - s) + y.room * s);
        const d = R.d(g.x0 + c[0] * st, g.y0 + c[1] * st) / st;
        if (d < 90) u = min(u, max(1.1, 1.86 * d));
        return u;
      });
      for (let k = 0; k < 2; k++) for (let i = 1; i < m; i++) W[i] = min(W[i], (W[i - 1] + 2 * W[i] + W[i + 1]) / 4);
      return { ...z, P, W, id: S.id.get(z.a) };
    });
    if (!q.maze) return laid();
    function laid() {
      // the way round every cell is known; now each strand finds its place (fair.js)
      const on = X.filter(x => x.on && !x.pass),
        no = new Map(on.map((x, i) => [x.i, i]));
      const far = p => {
          const u = clamp(p[0], 0, w - 1.001),
            z = clamp(p[1], 0, h - 1.001),
            i = floor(u),
            j = floor(z),
            a = u - i,
            b = z - j,
            k = j * w + i;
          return ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + w] * (1 - a) + D[k + w + 1] * a) * b) / st;
        },
        plait = q.kind == 'tri' ? 0.33 : 0.38,
        T = p => plait * (size(at(p[0], p[1])) || q.size / st),
        end = k => 2 * no.get(k >> 2) + (k & 1),
        from = new Map(A.map(z => [z.a, z])),
        ways = A.filter(z => !z.x.pass).map(z => {
          // from one crossing to the next, on through the passages between them
          const P = z.P.slice();
          let l = z;
          while (l.y.pass) {
            l = from.get(through(l.b, l.y));
            P.push(...l.P.slice(1));
          }
          return { a: end(z.a), b: end(l.b), P };
        });
      if (!on.length) return { items: [], strands: 0, crossings: 0, cells: V.length };
      const F = FA.fair(
          on.map(x => [x.x, x.y]),
          ways,
          { T, inside: far, progress: q.progress, rounds: q.steps && q.steps < 10 ? 34 : 80 },
        ),
        gap = max(0.05, (q.gap == null ? 0.16 : q.gap) * 0.72),
        B = FA.ribbons(F, {
          band: 0.63 + 0.7 * wish,
          gap,
          least: 0.35 / st,
          inside: p => R.d(g.x0 + p[0] * st, g.y0 + p[1] * st) / st,
          rim: 0.3,
        });
      return painted(B, on);
    }
    function painted(B, on) {
      const to = p => [g.x0 + p[0] * st, g.y0 + p[1] * st],
        c0 = R.box,
        mx = (c0[0] + c0[2]) / 2,
        my = (c0[1] + c0[3]) / 2,
        far = hypot(c0[2] - c0[0], c0[3] - c0[1]) / 2,
        from = p => hypot(p[0] - mx, p[1] - my) / far,
        items = [],
        over = [],
        ribbon = (l, I, e, k) => {
          // I: places along the strand; e: how far the first and the last one are taken towards the next
          const m = l.P.length,
            a = [],
            b = [];
          for (const i of I) {
            const p = l.P[(i + m - 1) % m],
              c = l.P[(i + 1) % m],
              n = hypot(c[0] - p[0], c[1] - p[1]) || 1,
              u = -(c[1] - p[1]) / n,
              v = (c[0] - p[0]) / n,
              z = l.W[i] / 2 + k;
            a.push(to([l.P[i][0] + u * z, l.P[i][1] + v * z]));
            b.push(to([l.P[i][0] - u * z, l.P[i][1] - v * z]));
          }
          return [...a, ...b.reverse()];
        };
      B.loops.forEach((l, z) => {
        const m = l.P.length;
        l.c = 1 + (z % (q.tones || 5));
        for (let i = 0; i < m; i += 6)
          items.push({
            P: [
              ribbon(
                l,
                Array.from({ length: 8 }, (_, k) => (i + k) % m),
                0,
                0,
              ),
            ],
            c: l.c,
            o: from(to(l.P[i])),
            seal: 0.4,
            part: 1,
          });
      });
      const done = [];
      B.reach.forEach((r, i) => {
        if (!r) return;
        const p = r[1], // the strand on the left of every cell goes over: that makes it over, under, over
          l = B.loops[p.z],
          m = l.P.length,
          I = [p.i];
        for (let d = 0, k = p.i; d < p.b && I.length < m;) {
          const n = (k + 1) % m;
          d += hypot(l.P[n][0] - l.P[k][0], l.P[n][1] - l.P[k][1]);
          if (d > p.h[1]) break;
          I.push(n);
          k = n;
        }
        for (let d = 0, k = p.i; d < p.a && I.length < m;) {
          const n = (k + m - 1) % m;
          d += hypot(l.P[n][0] - l.P[k][0], l.P[n][1] - l.P[k][1]);
          if (d > p.h[0]) break;
          I.unshift(n);
          k = n;
        }
        const f = from(to(l.P[p.i]));
        on[i].at = to(l.P[p.i]);
        over.push({ P: [ribbon(l, I, 0, p.gap)], c: 0, o: f });
        over.push({
          P: [ribbon(l, [(I[0] + m - 1) % m, ...I, (I[I.length - 1] + 1) % m], 0, 0)],
          c: l.c,
          o: f,
          seal: 0.2,
        });
        done.push({ p: to(l.P[p.i]), r: p.lies * st, a: p.a / p.h[0], b: p.b / p.h[1] });
      });
      return {
        items: [...items, ...over],
        strands: B.loops.length,
        crossings: done.length,
        cells: V.length,
        rule: X.map(x => ({ L: [to([V[x.a].x, V[x.a].y]), to([x.x, x.y]), to([V[x.b].x, V[x.b].y])] })),
        loops: B.loops.map((l, id) => ({ P: l.P.map(to), W: l.W.map(v => v * st), id })),
        X: done,
        // every place where strands can cross: p names it, at is where it is seen, a and b are the middles of its two cells
        spots: X.map(x => ({
          p: to([x.x, x.y]),
          at: x.at || to([x.x, x.y]),
          s: !x.on ? 1 : x.pass ? 2 : 0,
          a: to([V[x.a].x, V[x.a].y]),
          b: to([V[x.b].x, V[x.b].y]),
        })),
      };
    }
    // strands as ribbons: under parts first, then each over part with a gap beside it
    const to = p => [g.x0 + p[0] * st, g.y0 + p[1] * st],
      ribbon = (P, W, k) => {
        const a = [],
          b = [];
        for (let i = 0; i < P.length; i++) {
          const p = P[max(0, i - 1)],
            c = P[min(P.length - 1, i + 1)],
            l = hypot(c[0] - p[0], c[1] - p[1]) || 1,
            u = -(c[1] - p[1]) / l,
            v = (c[0] - p[0]) / l,
            z = W[i] / 2 + k;
          a.push(to([P[i][0] + u * z, P[i][1] + v * z]));
          b.push(to([P[i][0] - u * z, P[i][1] - v * z]));
        }
        return [...a, ...b.reverse()];
      };
    const byEnd = new Map();
    for (const z of A) {
      byEnd.set(z.a, [z.P, z.W]);
      byEnd.set(z.b, [z.P.slice().reverse(), z.W.slice().reverse()]);
    }
    const done = new Set(),
      loops = [];
    for (const z0 of A) {
      if (done.has(z0.a)) continue;
      let k = z0.a;
      const P = [],
        W = [];
      while (!done.has(k)) {
        const m = lk.next.get(k);
        done.add(k);
        done.add(m);
        const [p, q_] = byEnd.get(k);
        for (let i = 0; i < p.length - 1; i++) {
          P.push(p[i]);
          W.push(q_[i]);
        }
        k = through(m, X[m >> 2]);
      }
      loops.push({ P, W, id: z0.id });
    }
    const knots = X.filter(x => x.on),
      kg = new Map();
    for (const x of knots) {
      const k = floor(x.x / 12) + floor(x.y / 12) * 4096;
      if (!kg.has(k)) kg.set(k, []);
      kg.get(k).push(x);
    }
    const cross = (p, f) => {
      let b = 9;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const x of kg.get(floor(p[0] / 12) + i + (floor(p[1] / 12) + j) * 4096) || [])
            b = min(b, hypot(p[0] - x.x, p[1] - x.y) / (x.room * f));
      return b;
    };
    for (const l of loops) {
      // even steps, then a fair curve: smoothed forth and back so that it does not shrink, held where it crosses
      const n0 = l.P.length,
        S = [0];
      for (let i = 0; i < n0; i++) {
        const a = l.P[i],
          b = l.P[(i + 1) % n0];
        S.push(S[i] + hypot(b[0] - a[0], b[1] - a[1]));
      }
      const n = max(12, round(S[n0] / 1.25)),
        P = [],
        W = [];
      for (let i = 0, j = 0; i < n; i++) {
        const s = (S[n0] * i) / n;
        while (S[j + 1] < s) j++;
        const f = (s - S[j]) / (S[j + 1] - S[j] || 1),
          a = l.P[j],
          b = l.P[(j + 1) % n0];
        P.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
        W.push(l.W[j] + f * (l.W[(j + 1) % n0] - l.W[j]));
      }
      const hold = P.map(p => {
        const c = q.maze ? 9 : cross(p, 1);
        return c < 0.5 ? 0.35 : 1;
      });
      let Q = P;
      for (let t = 0; t < (q.maze ? 10 : 26); t++) {
        const m = t % 2 ? -0.52 : 0.5;
        Q = Q.map((p, i) => {
          const a = Q[(i + n - 1) % n],
            b = Q[(i + 1) % n],
            k = m * hold[i];
          return [p[0] + k * ((a[0] + b[0]) / 2 - p[0]), p[1] + k * ((a[1] + b[1]) / 2 - p[1])];
        });
      }
      l.P = Q;
      l.W = W;
    }
    const ng = new Map();
    loops.forEach((l, z) =>
      l.P.forEach((p, i) => {
        const k = floor(p[0] / 6) + floor(p[1] / 6) * 4096;
        if (!ng.has(k)) ng.set(k, []);
        ng.get(k).push([z, i, p]);
      }),
    );
    const space = max(0.7 / st, (0.05 * q.size) / st);
    loops.forEach((l, z) => {
      const n = l.P.length;
      l.W = l.W.map((v, i) => {
        const p = l.P[i],
          d = R.d(g.x0 + p[0] * st, g.y0 + p[1] * st) / st;
        if (d < 90) v = min(v, max(0.9, 2 * d - 0.4));
        if (!q.maze && cross(p, 1.05) < 1.0) return v;
        const e = min(3, ceil((v + space) / 6));
        let m = v + space;
        for (let a = -e; a <= e; a++)
          for (let b = -e; b <= e; b++)
            for (const [y, j, c] of ng.get(floor(p[0] / 6) + a + (floor(p[1] / 6) + b) * 4096) || []) {
              if (y == z) {
                const t = abs(i - j);
                if (min(t, n - t) * 1.25 < v * 1.7 + 2) continue;
              }
              const f = hypot(c[0] - p[0], c[1] - p[1]);
              if (f < m) {
                if (!q.maze && cross(c, 1.05) < 1 && f < 1) continue;
                m = f;
              }
            }
        return max(0.8, m - space);
      }); // no wider than the room beside it
      for (let t = 0; t < 10; t++) {
        const S = l.W;
        l.W = S.map((v, i) => min(v, (S[(i + n - 1) % n] + 2 * v + S[(i + 1) % n]) / 4));
      }
    });
    const items = [],
      over = [],
      c0 = R.box,
      mx = (c0[0] + c0[2]) / 2,
      my = (c0[1] + c0[3]) / 2,
      Rr = hypot(c0[2] - c0[0], c0[3] - c0[1]) / 2,
      gap = q.gap == null ? 0.16 : q.gap,
      ink = l => (q.maze ? 1 : 1 + (l.id % (q.tones || 5))),
      o = p => {
        const z = to(p);
        return hypot(z[0] - mx, z[1] - my) / Rr;
      };
    for (const l of loops) {
      const n = l.P.length;
      l.sum = l.W.reduce((a, b) => a + b, 0) / n;
      for (let i = 0; i < n; i += 5) {
        const I = Array.from({ length: 7 }, (_, k) => (i + k) % n);
        items.push({
          P: [
            ribbon(
              I.map(k => l.P[k]),
              I.map(k => l.W[k]),
              0,
            ),
          ],
          c: ink(l),
          o: o(l.P[i]),
          seal: 0.8,
          part: 1,
        });
      }
    }
    const near = new Map();
    for (const l of loops)
      l.P.forEach((p, i) => {
        const k = floor(p[0] / 4) + floor(p[1] / 4) * 4096;
        if (!near.has(k)) near.set(k, []);
        near.get(k).push([l, i]);
      });
    for (const x of X) {
      if (!x.on || x.pass) continue; // the strand that comes from the left of cell a goes over, always: that makes it over, under, over
      const want = [x.ex * 0.707 + x.ey * 0.707, x.ey * 0.707 - x.ex * 0.707];
      let best = null;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const [l, i] of near.get(floor(x.x / 4) + a + (floor(x.y / 4) + b) * 4096) || []) {
            const p = l.P[i],
              d = hypot(p[0] - x.x, p[1] - x.y);
            if (d > x.room) continue;
            const n = l.P.length,
              u = l.P[(i + n - 1) % n],
              v = l.P[(i + 1) % n],
              c = abs((v[0] - u[0]) * want[0] + (v[1] - u[1]) * want[1]) / (hypot(v[0] - u[0], v[1] - u[1]) || 1);
            const s = d - 1.4 * x.room * c;
            if (c > 0.5 && (!best || s < best.s)) best = { s, l, i };
          }
      if (!best) continue;
      const { l, i } = best,
        n = l.P.length,
        half = x.room * band * 1.55 + 0.6,
        I = [i];
      let d = 0,
        k = i;
      while (d < half && I.length < n / 2) {
        const m = (k + 1) % n;
        d += hypot(l.P[m][0] - l.P[k][0], l.P[m][1] - l.P[k][1]);
        I.push(m);
        k = m;
      }
      d = 0;
      k = i;
      while (d < half && I.length < n - 1) {
        const m = (k + n - 1) % n;
        d += hypot(l.P[m][0] - l.P[k][0], l.P[m][1] - l.P[k][1]);
        I.unshift(m);
        k = m;
      }
      const P = I.map(k => l.P[k]),
        W = I.map(k => l.W[k]),
        f = o([x.x, x.y]);
      over.push({ P: [ribbon(P, W, max(0.55 / st, gap * x.room))], c: 0, o: f });
      const lead = I.length > 4 ? 1 : 0;
      over.push({
        P: [
          ribbon(
            [l.P[(I[0] + n - 1) % n], ...P, l.P[(I[I.length - 1] + 1) % n]],
            [l.W[(I[0] + n - 1) % n], ...W, l.W[(I[I.length - 1] + 1) % n]],
            0,
          ),
        ],
        c: ink(l),
        o: f,
        seal: 0.3,
      });
    }
    const rule = X.map(x => ({ L: [to([V[x.a].x, V[x.a].y]), to([x.x, x.y]), to([V[x.b].x, V[x.b].y])] }));
    return {
      items: [...items, ...over],
      strands: loops.length,
      crossings: X.filter(x => x.on && !x.pass).length,
      cells: V.length,
      rule,
      loops: loops.map(l => ({ P: l.P.map(to), W: l.W.map(v => v * st), id: l.id })),
      X: X.filter(x => x.on && !x.pass).map(x => ({ p: to([x.x, x.y]), r: x.room * st })),
    };
  }
  const O = { weave, cells, walls, widths, raster, along };
  if (node) module.exports = O;
  else root.Cells = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
