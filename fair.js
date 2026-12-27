/* Puts the strands of a knot in their places.
   What crosses what is settled before; here only the places change. Every point is moved by five rules:
   run smoothly, cross at a right angle, keep away from every other strand, stay inside, keep even steps.
   No step is ever longer than a part of the room beside the point, so no strand can jump over another: the knot stays the knot.
   At the end each ribbon is made as wide as the narrowest place around it allows. So nothing can touch, whatever the settings are. */
(function (root) {
  'use strict';
  const { min, max, abs, floor, round, hypot, sqrt, atan2, cos, sin, PI } = Math;
  const MARGIN = 0.12; // of the widest room: a wider list holds longer but has more pairs in it
  /* Points sorted into squares of size r, row by row, each square in the order of the points.
     Squares beside one another follow one another in list, so three of them are one run: start[k] .. start[k + 3] */
  function squares(x, y, r) {
    const n = x.length,
      col = new Int32Array(n),
      row = new Int32Array(n);
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (let i = 0; i < n; i++) {
      const u = (col[i] = floor(x[i] / r)),
        v = (row[i] = floor(y[i] / r));
      a = min(a, u);
      b = min(b, v);
      c = max(c, u);
      d = max(d, v);
    }
    const w = c - a + 1,
      h = d - b + 1,
      start = new Int32Array(w * h + 1),
      list = new Int32Array(n);
    for (let i = 0; i < n; i++) start[(row[i] = (row[i] - b) * w + (col[i] -= a)) + 1]++;
    for (let k = 0; k < w * h; k++) start[k + 1] += start[k];
    const fill = start.slice();
    for (let i = 0; i < n; i++) list[fill[row[i]]++] = i;
    return { w, h, start, list, col, square: row };
  }
  /* X: [[x, y]] the crossings.
     arcs: [{ a, b, P }] the pieces of strand between them; a and b are 2 * crossing + strand (0 or 1), P: points, both ends included.
     o: { T(p): how far apart strands should lie there, inside(p): distance to the edge, [slope(p)], rounds, hold }
     -> { X, arcs: [{ a, b, P, W }], reach: [[for strand 0, for strand 1]] } */
  function fair(X, arcs, o) {
    const nx = X.length,
      na = arcs.length,
      T0 = o.T(X[0] || arcs[0].P[0]),
      seg = arcs.map(z => {
        let l = 0;
        for (let i = 1; i < z.P.length; i++) l += hypot(z.P[i][0] - z.P[i - 1][0], z.P[i][1] - z.P[i - 1][1]);
        const t = o.T(z.P[z.P.length >> 1]);
        return max(z.a >> 1 == z.b >> 1 ? 9 : 5, min(60, round(l / (0.26 * t))));
      }),
      first = [];
    let n = nx;
    for (let i = 0; i < na; i++) {
      first.push(n);
      n += seg[i] - 1;
    }
    const x = new Float64Array(n),
      y = new Float64Array(n),
      T = new Float64Array(n),
      arc = new Int32Array(n).fill(-1),
      at = new Int32Array(n),
      id = (i, k) => (k <= 0 ? arcs[i].a >> 1 : k >= seg[i] ? arcs[i].b >> 1 : first[i] + k - 1);
    X.forEach((p, i) => {
      x[i] = p[0];
      y[i] = p[1];
    });
    arcs.forEach((z, i) => {
      // the same number of steps, all equally long
      const S = [0],
        P = z.P;
      for (let j = 1; j < P.length; j++) S.push(S[j - 1] + hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
      for (let k = 1, j = 1; k < seg[i]; k++) {
        const s = (S[S.length - 1] * k) / seg[i];
        while (j < P.length - 1 && S[j] < s) j++;
        const f = (s - S[j - 1]) / (S[j] - S[j - 1] || 1),
          q = first[i] + k - 1;
        x[q] = P[j - 1][0] + f * (P[j][0] - P[j - 1][0]);
        y[q] = P[j - 1][1] + f * (P[j][1] - P[j - 1][1]);
        arc[q] = i;
        at[q] = k;
      }
    });
    // the four ways out of every crossing: strand 0 in and out, strand 1 in and out
    const ways = Array.from({ length: nx }, () => [[], []]);
    arcs.forEach((z, i) => {
      ways[z.a >> 1][z.a & 1].push([i, 0]);
      ways[z.b >> 1][z.b & 1].push([i, 1]);
    });
    const step = ([i, e], k) => (k > seg[i] ? -1 : id(i, e ? seg[i] - k : k)),
      before = new Int32Array(n * 4).fill(-1); // for every point the two before and the two after it, along its strand
    const link = (q, L) => L.forEach((v, i) => (before[4 * q + i] = v));
    const beyond = (c, s, w, k) => {
      const e = ways[c][s].find(v => v[0] != w[0] || v[1] != w[1]);
      return e ? step(e, k) : -1;
    };
    arcs.forEach((z, i) => {
      for (let k = 1; k < seg[i]; k++) {
        const q = id(i, k);
        link(q, [
          k > 1 ? id(i, k - 2) : beyond(z.a >> 1, z.a & 1, [i, 0], 1),
          id(i, k - 1),
          id(i, k + 1),
          k < seg[i] - 1 ? id(i, k + 2) : beyond(z.b >> 1, z.b & 1, [i, 1], 1),
        ]);
      }
    });
    const long = new Float64Array(na),
      measure = () => {
        for (let i = 0; i < na; i++) {
          let l = 0;
          for (let k = 0; k < seg[i]; k++) l += hypot(x[id(i, k + 1)] - x[id(i, k)], y[id(i, k + 1)] - y[id(i, k)]);
          long[i] = l;
        }
        for (let q = 0; q < n; q++) T[q] = o.T([x[q], y[q]]);
      };
    // how near two points may come to each other, seen that their strands may be on their way to a crossing. -1: they are the same stretch
    let kin = false;
    const share = (p, q) => {
      kin = false;
      const i = arc[p],
        j = arc[q];
      if (i < 0 && j < 0) return 1e9;
      if (i < 0 || j < 0) {
        const c = i < 0 ? p : q,
          a = i < 0 ? j : i,
          k = i < 0 ? at[q] : at[p],
          z = arcs[a],
          h = long[a] / seg[a];
        let r = 1e9;
        if (z.a >> 1 == c) r = k * h;
        if (z.b >> 1 == c) r = min(r, (seg[a] - k) * h);
        if (r < 1e9) kin = true;
        return 0.62 * r;
      }
      const A = arcs[i],
        B = arcs[j];
      // Only neighbouring arcs can share a crossing. Keep both ends for self-loops.
      if (i == j && A.a >> 1 != A.b >> 1) return 0.62 * abs(at[p] - at[q]) * (long[i] / seg[i]);
      if (A.a >> 1 != B.a >> 1 && A.a >> 1 != B.b >> 1 && A.b >> 1 != B.a >> 1 && A.b >> 1 != B.b >> 1) return 1e9;
      const hi = long[i] / seg[i],
        hj = long[j] / seg[j];
      let r = i == j ? 0.62 * abs(at[p] - at[q]) * hi : 1e9;
      for (let e = 0; e < 2; e++) {
        const u = e ? A.b : A.a,
          s = (e ? seg[i] - at[p] : at[p]) * hi;
        for (let f = 0; f < 2; f++) {
          const v = f ? B.b : B.a;
          if (u >> 1 != v >> 1 || (i == j && e == f)) continue;
          const t = (f ? seg[j] - at[q] : at[q]) * hj;
          if ((u & 1) == (v & 1)) r = min(r, 0.62 * (s + t));
          else {
            const g = 0.88 * hypot(s, t);
            if (g < r) {
              r = g;
              kin = true;
            }
          }
        }
      }
      return r;
    };
    // The pairs that can matter, kept for several rounds. Between two measures the room of a pair and how near it may come stay
    // the same, so they are worked out once. Reach is widened by a margin: the list holds until a point has gone half of that.
    let pair = new Int32Array(16 * n),
      lim = new Float64Array(24 * n), // for every pair: pushed apart below this, counted as near below this, the larger one squared
      count = 0;
    const lx = new Float64Array(n),
      ly = new Float64Array(n);
    const list = (far, margin) => {
      const { w: gw, h: gh, start, list: order, col, square } = squares(x, y, far + margin);
      lx.set(x);
      ly.set(y);
      count = 0;
      for (let i = 0; i < n; i++) {
        const p = order[i],
          u = col[p],
          c = square[p],
          left = u ? 1 : 0,
          right = u < gw - 1 ? 1 : 0,
          below = c + gw < gw * gh ? c + gw : -1;
        // the rest of its own square and the one to the right, then the three in the next row
        for (let k = 0; k < (below < 0 ? 1 : 2); k++)
          for (let j = k ? start[below - left] : i + 1, end = start[(k ? below : c) + right + 1]; j < end; j++) {
            const q = order[j],
              dx = x[p] - x[q],
              dy = y[p] - y[q],
              d2 = dx * dx + dy * dy,
              m = (T[p] + T[q]) / 2;
            if (d2 >= (m + margin) * (m + margin)) continue;
            const s = share(p, q),
              w = min(m, s),
              near = s > 0.9 * m || !kin ? (s >= m ? m : s / 1.6) : s > 0.35 * m ? m : 0,
              most = max(w, near);
            if (d2 >= (most + margin) * (most + margin)) continue;
            if (2 * count == pair.length) {
              const P = new Int32Array(2 * pair.length),
                L = new Float64Array(2 * lim.length);
              P.set(pair);
              L.set(lim);
              pair = P;
              lim = L;
            }
            pair[2 * count] = p;
            pair[2 * count + 1] = q;
            lim[3 * count] = w;
            lim[3 * count + 1] = near;
            lim[3 * count++ + 2] = most * most;
          }
      }
    };
    const moved = r => {
      for (let q = 0; q < n; q++) {
        const dx = x[q] - lx[q],
          dy = y[q] - ly[q];
        if (dx * dx + dy * dy > r * r) return true;
      }
      return false;
    };
    // one and two steps out of every crossing, in the order of ways
    const outs = new Int32Array(8 * nx).fill(-1);
    ways.forEach((W, c) => {
      if (W[0].length < 2 || W[1].length < 2) return;
      [W[0][0], W[0][1], W[1][0], W[1][1]].forEach((e, k) => {
        outs[8 * c + k] = step(e, 1);
        outs[8 * c + 4 + k] = step(e, 2);
      });
    });
    const mx = new Float64Array(n),
      my = new Float64Array(n),
      free = new Float64Array(n),
      slope =
        o.slope ||
        (p => {
          const e = 0.02 * T0;
          return [
            o.inside([p[0] + e, p[1]]) - o.inside([p[0] - e, p[1]]),
            o.inside([p[0], p[1] + e]) - o.inside([p[0], p[1] - e]),
          ];
        }),
      rounds = o.rounds == null ? 70 : o.rounds,
      x0 = o.hold ? x.slice() : null,
      y0 = o.hold ? y.slice() : null;
    let far = 0;
    for (let t = 0; t < rounds; t++) {
      o.progress?.(t / rounds);
      if (t % 6 == 0) {
        measure();
        far = 0;
        for (let q = 0; q < n; q++) far = max(far, T[q]);
        list(far, MARGIN * far);
      } else if (moved((MARGIN * far) / 2)) list(far, MARGIN * far);
      mx.fill(0);
      my.fill(0);
      free.fill(1e9);
      for (let i = 0; i < count; i++) {
        const p = pair[2 * i],
          q = pair[2 * i + 1],
          dx = x[p] - x[q],
          dy = y[p] - y[q],
          d2 = dx * dx + dy * dy;
        if (d2 >= lim[3 * i + 2]) continue;
        const d = sqrt(d2) || 1e-6,
          w = lim[3 * i];
        if (d < lim[3 * i + 1]) {
          if (d < free[p]) free[p] = d;
          if (d < free[q]) free[q] = d;
        }
        if (d >= w) continue;
        const f = (0.12 * (w - d)) / d;
        mx[p] += f * dx;
        my[p] += f * dy;
        mx[q] -= f * dx;
        my[q] -= f * dy;
      }
      for (let q = nx; q < n; q++) {
        const a = before[4 * q],
          b = before[4 * q + 1],
          c = before[4 * q + 2],
          d = before[4 * q + 3];
        let ux = (x[b] + x[c]) / 2 - x[q],
          uy = (y[b] + y[c]) / 2 - y[q];
        if (a >= 0 && d >= 0) {
          // the fourth difference: bends spread out, but a round stays as large as it is
          const hx = (4 * (x[b] + x[c]) - x[a] - x[d]) / 6 - x[q],
            hy = (4 * (y[b] + y[c]) - y[a] - y[d]) / 6 - y[q],
            tx = x[c] - x[b],
            ty = y[c] - y[b],
            l = tx * tx + ty * ty || 1,
            g = (ux * tx + uy * ty) / l;
          ux = 0.5 * g * tx + 0.5 * ux + 0.8 * hx;
          uy = 0.5 * g * ty + 0.5 * uy + 0.8 * hy;
        }
        mx[q] += 0.32 * ux; // the quickest wave shrinks by 2.67 * 0.8 + ... times this: it must stay well below 2, or the strand starts to shake
        my[q] += 0.32 * uy;
      }
      for (let c = 0; c < nx; c++) {
        const o1 = 8 * c,
          o2 = o1 + 4;
        if (outs[o1] < 0) continue;
        let sx = 0,
          sy = 0;
        for (let k = 0; k < 4; k++) {
          sx += 4 * x[outs[o1 + k]] - (outs[o2 + k] < 0 ? x[outs[o1 + k]] : x[outs[o2 + k]]);
          sy += 4 * y[outs[o1 + k]] - (outs[o2 + k] < 0 ? y[outs[o1 + k]] : y[outs[o2 + k]]);
        }
        mx[c] += 0.4 * (sx / 12 - x[c]);
        my[c] += 0.4 * (sy / 12 - y[c]);
        // both strands straight, and at a right angle
        const A = atan2(
          y[outs[o2 + 1]] - y[outs[o2]] || y[outs[o1 + 1]] - y[outs[o1]],
          x[outs[o2 + 1]] - x[outs[o2]] || x[outs[o1 + 1]] - x[outs[o1]],
        );
        let B =
          atan2(
            y[outs[o2 + 3]] - y[outs[o2 + 2]] || y[outs[o1 + 3]] - y[outs[o1 + 2]],
            x[outs[o2 + 3]] - x[outs[o2 + 2]] || x[outs[o1 + 3]] - x[outs[o1 + 2]],
          ) - A;
        while (B <= -PI) B += 2 * PI;
        while (B > PI) B -= 2 * PI;
        const fix = ((B > 0 ? PI / 2 : -PI / 2) - B) / 2;
        for (let k = 0; k < 4; k++) {
          const g = k < 2 ? A - fix : A + B + fix,
            way = k % 2 ? 1 : -1,
            ex = way * cos(g),
            ey = way * sin(g);
          for (let j = 0; j < 2; j++) {
            const q = outs[(j ? o2 : o1) + k],
              f = j ? 0.06 : 0.1;
            if (q < nx) continue;
            const dx = x[q] - x[c],
              dy = y[q] - y[c],
              r = sqrt(dx * dx + dy * dy);
            mx[q] += f * (r * ex - dx);
            my[q] += f * (r * ey - dy);
          }
        }
      }
      for (let q = 0; q < n; q++) {
        if (o.hold) {
          mx[q] += o.hold * (x0[q] - x[q]);
          my[q] += o.hold * (y0[q] - y[q]);
        }
        const l = sqrt(mx[q] * mx[q] + my[q] * my[q]);
        const most = min(0.12 * T[q], 0.24 * free[q]);
        if (l > most) {
          mx[q] *= most / l;
          my[q] *= most / l;
        }
        let u = x[q] + mx[q],
          v = y[q] + my[q];
        if (o.inside) {
          const need = 0.46 * T[q],
            d = o.inside([u, v]);
          if (d < need) {
            const s = slope([u, v]),
              k = hypot(...s);
            if (k > 1e-9) {
              const f = min(need - d, most) / k;
              u += s[0] * f;
              v += s[1] * f;
            }
          }
        }
        x[q] = u;
        y[q] = v;
      }
    }
    measure();
    return { x, y, n, nx, arcs, seg, id, long, ways, T };
  }
  /* The finished strands: closed curves through all points, with a width at every place.
     o: { band, gap: both as parts of T, least: the least gap, inside, fine: steps between two points } */
  function ribbons(F, o) {
    const { x, y, n, nx, arcs, seg, id, ways, T } = F,
      fine = o.fine || 3,
      room = t => max(o.gap * t, o.least || 0), // the line of ground beside a ribbon: narrow where the strands lie close
      used = new Uint8Array(arcs.length),
      loops = [];
    for (let i0 = 0; i0 < arcs.length; i0++) {
      if (used[i0]) continue;
      const Q = [],
        pass = [];
      let i = i0,
        e = 0;
      while (!used[i]) {
        used[i] = 1;
        pass.push({ x: (e ? arcs[i].b : arcs[i].a) >> 1, s: (e ? arcs[i].b : arcs[i].a) & 1, i: Q.length * fine });
        for (let k = 0; k < seg[i]; k++) Q.push(id(i, e ? seg[i] - k : k));
        const z = e ? arcs[i].a : arcs[i].b,
          w = ways[z >> 1][z & 1].find(v => v[0] != i || v[1] != (e ? 0 : 1));
        if (!w) break;
        [i, e] = w;
      }
      const m = Q.length,
        P = [],
        t = [];
      for (let k = 0; k < m; k++) {
        const a = Q[(k + m - 1) % m],
          b = Q[k],
          c = Q[(k + 1) % m],
          d = Q[(k + 2) % m],
          l0 = hypot(x[b] - x[a], y[b] - y[a]) || 1e-9,
          l1 = hypot(x[c] - x[b], y[c] - y[b]) || 1e-9,
          l2 = hypot(x[d] - x[c], y[d] - y[c]) || 1e-9;
        for (let j = 0; j < fine; j++) {
          // through the points, and never past them: the slope at a point is no steeper than the shorter side allows
          const u = j / fine,
            g = v => {
              const h = v[c] - v[b],
                s0 = ((v[c] - v[a]) * l1) / (l0 + l1),
                s1 = ((v[d] - v[b]) * l1) / (l1 + l2);
              return v[b] + u * (s0 + u * (3 * h - 2 * s0 - s1 + u * (s0 + s1 - 2 * h)));
            };
          P.push([g(x), g(y)]);
          t.push(T[b] * (1 - u) + T[c] * u);
        }
      }
      if (o.inside)
        for (let r = 0; r < 4; r++)
          for (let k = 0; k < P.length; k++) {
            // between two points a strand may cut a sharp corner of the shape: it is taken back in
            const d = o.inside(P[k]),
              need = 0.2 * t[k],
              e = 0.05 * t[k];
            if (d >= need) continue;
            const [u, v] = P[k],
              sx = o.inside([u + e, v]) - o.inside([u - e, v]),
              sy = o.inside([u, v + e]) - o.inside([u, v - e]),
              l = hypot(sx, sy);
            if (l > 1e-9) P[k] = [u + (0.7 * (need - d) * sx) / l, v + (0.7 * (need - d) * sy) / l];
          }
      const S = [0];
      for (let k = 0; k < P.length; k++) {
        const b = P[(k + 1) % P.length];
        S.push(S[k] + hypot(b[0] - P[k][0], b[1] - P[k][1]));
      }
      loops.push({ P, S, W: t.map(v => v * o.band), T: t, pass });
    }
    // limits
    const at = Array.from({ length: nx }, () => []);
    loops.forEach((l, z) => l.pass.forEach((p, k) => (at[p.x][p.s] = { z, k, i: p.i })));
    const dir = (l, i) => {
      const m = l.P.length,
        a = l.P[(i + m - 1) % m],
        b = l.P[(i + 1) % m],
        r = hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / r, (b[1] - a[1]) / r];
    };
    const half = (l, k) => {
        // from a crossing to the middle of the way to the next one, on both sides
        const m = l.pass.length,
          L = l.S[l.S.length - 1],
          s = l.S[l.pass[k].i];
        if (m < 2) return [L / 2, L / 2];
        const b = l.S[l.pass[(k + 1) % m].i],
          a = l.S[l.pass[(k + m - 1) % m].i];
        return [((s - a + L) % L || L) / 2, ((b - s + L) % L || L) / 2];
      },
      cross = at.map((c, i) => {
        if (!c[0] || !c[1]) return null;
        const u = dir(loops[c[0].z], c[0].i),
          v = dir(loops[c[1].z], c[1].i);
        const s = max(0.05, abs(u[0] * v[1] - u[1] * v[0])),
          k = sqrt(max(0, 1 - s * s)),
          far = min(...c.flatMap(p => half(loops[p.z], p.k)));
        const w = max(0, (2 * (0.94 * far * s - room(loops[c[0].z].T[c[0].i]))) / (1 + k)); // the bridge ends before the middle of the way to the next crossing
        for (const p of c) loops[p.z].W[p.i] = min(loops[p.z].W[p.i], w);
        return { s, k };
      });
    // a ribbon that is wider than its bend is tight would fold over itself
    for (const l of loops) {
      const m = l.P.length;
      for (let i = 0; i < m; i++) {
        const a = l.P[(i + m - fine) % m],
          b = l.P[i],
          c = l.P[(i + fine) % m],
          u = hypot(b[0] - a[0], b[1] - a[1]),
          v = hypot(c[0] - b[0], c[1] - b[1]),
          w = hypot(c[0] - a[0], c[1] - a[1]),
          k = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
        if (k > 1e-9) l.W[i] = min(l.W[i], (1.75 * u * v * w) / (2 * k));
      }
    }
    // every place of a ribbon against every other place
    const pts = [];
    loops.forEach((l, z) => {
      let k = 0;
      const m = l.pass.length,
        L = l.S[l.S.length - 1];
      l.P.forEach((p, i) => {
        while (k + 1 < m && l.pass[k + 1].i <= i) k++;
        const a = l.pass[k],
          b = l.pass[(k + 1) % m] || a;
        pts.push({
          p,
          l,
          z,
          i,
          s: l.S[i],
          a: a.x,
          da: l.S[i] - l.S[a.i],
          pa: a.s,
          b: b.x,
          db: (l.S[b.i] - l.S[i] + L) % L,
          pb: b.s,
          L,
        });
        if (o.inside) l.W[i] = min(l.W[i], max(0, 2 * o.inside(p) - (o.rim || 0)));
      });
    });
    let R = 0;
    for (const l of loops) for (const w of l.W) R = max(R, w);
    R += max(...loops.map(l => l.T.reduce((a, t) => max(a, room(t)), 0)));
    for (const l of loops) for (const t of l.T) R = max(R, 0.05 * t); // even when every ribbon is pinched to nothing
    const N = pts.length,
      px = Float64Array.from(pts, q => q.p[0]),
      py = Float64Array.from(pts, q => q.p[1]),
      pw = Float64Array.from(pts, q => q.l.W[q.i]),
      pt = Float64Array.from(pts, q => q.l.T[q.i]),
      { w: gw, h: gh, start, list, col, square } = squares(py, px, R); // columns: the order of the pairs decides who gives way first
    // the pairs that are close enough to matter are found once; ribbons only ever get narrower
    const close = [];
    for (let n0 = 0; n0 < N; n0++) {
      const q = pts[n0],
        v = col[n0],
        u = (square[n0] - v) / gw;
      for (let a = max(0, u - 1); a <= min(gh - 1, u + 1); a++)
        for (let j = start[a * gw + max(0, v - 1)], end = start[a * gw + min(gw - 1, v + 1) + 1]; j < end; j++) {
          const m = list[j];
          if (m <= n0) continue;
          const gap = room((pt[n0] + pt[m]) / 2),
            limit = (pw[n0] + pw[m]) / 2 + gap,
            dx = px[n0] - px[m],
            dy = py[n0] - py[m];
          if (abs(dx) >= limit || abs(dy) >= limit || dx * dx + dy * dy > 1.000001 * limit * limit) continue;
          const d = hypot(dx, dy);
          if (d >= limit) continue;
          const r = pts[m];
          // as long as the ribbons are wider than this, the two places may lie on each other
          let from = 1e9;
          if (q.z == r.z) {
            const s = abs(q.s - r.s);
            from = min(s, q.L - s) / 1.5; // the same bend
          }
          for (let c = 0; c < 2; c++)
            for (let e = 0; e < 2; e++)
              if ((c ? q.b : q.a) == (e ? r.b : r.a) && (c ? q.pb : q.pa) != (e ? r.pb : r.pa))
                from = min(
                  from,
                  (max(c ? q.db : q.da, e ? r.db : r.da) * max(0.5, (cross[c ? q.b : q.a] || { s: 1 }).s)) / 1.12,
                ); // on their way over each other: longer when they cross at a slant
          // apart() acts only while d < need <= from, so a pair with from <= d can never matter
          if (from >= gap && from > d) close.push([q, r, d, from, gap]);
        }
    }
    const apart = () => {
      for (const [q, r, d, from, gap] of close) {
        const w0 = q.l.W[q.i],
          w1 = r.l.W[r.i],
          need = (w0 + w1) / 2 + gap;
        if (d >= need || from < need) continue;
        // In a tight passage reserve two minimum gaps of width for the
        // ribbon before spending spare clearance on a decorative gap.
        const least = o.least || 0,
          space = least ? min(gap, max(least, d - 2 * least)) : gap,
          w = max(0, d - space);
        const lo = min(w0, w1),
          x0 = lo <= w ? 2 * w - lo : w;
        if (w0 > w1) {
          q.l.W[q.i] = min(w0, x0);
          r.l.W[r.i] = min(w1, w);
        } else {
          r.l.W[r.i] = min(w1, x0);
          q.l.W[q.i] = min(w0, w);
        }
      }
    };
    apart();
    // one width for all as far as it goes; where it must be less it changes slowly
    const all = [];
    for (const l of loops) l.W.forEach((w, i) => all.push(w / l.T[i]));
    all.sort((a, b) => a - b);
    const even = all[floor(all.length * 0.3)] || o.band;
    const calm = only => {
      for (const l of loops) {
        const m = l.W.length;
        if (!only) for (let i = 0; i < m; i++) l.W[i] = min(l.W[i], 1.06 * even * l.T[i]);
        for (let t = 0; t < 2; t++) {
          for (let i = 1; i <= m; i++) l.W[i % m] = min(l.W[i % m], l.W[i - 1] + 0.12 * (l.S[i] - l.S[i - 1]));
          for (let i = m - 1; i >= 0; i--) l.W[i] = min(l.W[i], l.W[(i + 1) % m] + 0.12 * (l.S[i + 1] - l.S[i]));
        }
      }
    };
    calm();
    // narrower ribbons are a shorter way over each other, so more places have to keep apart: again until nothing changes
    for (let t = 0; t < 4; t++) {
      const was = loops.reduce((v, l) => v + l.W.reduce((x, w) => x + w, 0), 0);
      apart();
      calm(true);
      if (was - loops.reduce((v, l) => v + l.W.reduce((x, w) => x + w, 0), 0) < 1e-5 * was) break;
    }
    // how long the bridge is on both sides of every crossing
    const reach = cross.map((c, i) => {
      if (!c) return null;
      const gap = room(loops[at[i][0].z].T[at[i][0].i]),
        w = at[i].map(p => loops[p.z].W[p.i]),
        lies = ((w[0] + w[1]) / 2 + gap) / c.s; // so far from the crossing the two may lie on each other
      return at[i].map((p, k) => {
        const r = (w[1 - k] / 2 + gap) / c.s + ((w[k] / 2) * c.k) / c.s,
          h = half(loops[p.z], p.k);
        return { ...p, a: min(r, h[0]), b: min(r, h[1]), h, lies, gap };
      });
    });
    return { loops, reach };
  }
  /* a knot from curves.js or engine.js, pulled into shape: [x, y, height] for every strand, all closed */
  function eased(knot, o = {}) {
    const N = knot.crossings.length,
      S = knot.strands;
    if (N < 2 || S.some(s => s.open || s.passes.length < 2)) return null;
    const X = knot.crossings.map(x => x.p),
      arcs = [],
      at = (b, t) =>
        [0, 1].map(k => {
          const u = 1 - t;
          return u * u * u * b[0][k] + 3 * u * u * t * b[1][k] + 3 * u * t * t * b[2][k] + t * t * t * b[3][k];
        });
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (const s of S) {
      const V = s.passes.slice().sort((p, q) => p.b - q.b),
        m = s.bez.length;
      V.forEach((p, i) => {
        const q = V[(i + 1) % V.length],
          n = (q.b - p.b + m) % m || m,
          P = [X[p.x]];
        for (let k = 0; k < n; k++) for (let j = k ? 0 : 1; j < 6; j++) P.push(at(s.bez[(p.b + k) % m], j / 6));
        P.push(X[q.x]);
        for (const z of P) {
          a = min(a, z[0]);
          b = min(b, z[1]);
          c = max(c, z[0]);
          d = max(d, z[1]);
        }
        arcs.push({ a: 2 * p.x + (p.over ? 1 : 0), b: 2 * q.x + (q.over ? 1 : 0), P });
      });
    }
    const T = (o.apart || 0.5) * sqrt(((c - a) * (d - b)) / (N + 1)),
      F = fair(X, arcs, {
        T: () => T,
        inside: ([x, y]) => min(x - a, c - x, y - b, d - y) + 0.46 * T,
        rounds: o.rounds || 260,
        hold: 0.004,
      }),
      B = ribbons(F, { band: 1, gap: 0, fine: 3 });
    // a point's height: above at a bridge, below under one, and evenly in between
    return B.loops.map(l => {
      const m = l.P.length,
        V = l.pass;
      return l.P.map((p, i) => {
        let k = V.length - 1;
        while (k > 0 && V[k].i > i) k--;
        const q = V[k],
          r = V[(k + 1) % V.length],
          f = (i - q.i) / ((r.i - q.i + m) % m || m);
        return [p[0], p[1], (q.s ? 1 : -1) * (1 - f) + (r.s ? 1 : -1) * f];
      });
    });
  }
  const O = { fair, ribbons, eased };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Fair = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
