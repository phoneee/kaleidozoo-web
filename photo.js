/* Any picture as a pattern. First the picture is read: lightness and colour as the eye sees them, how strongly it changes and in which direction.
   Then it is made again from dots, lines, tiles, glass, brush strokes, stitches or one single line, or laid out again and again by one of the 17 repeats.
   read(im) -> a picture that can be asked;  remake(kind, pic, R, q) -> figures;  domain(group, size) -> the piece that a repeat needs. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region,
    CO = node ? require('../studio/colour.js') : root.Colour,
    W = node ? require('./repeats.js') : root.Repeats;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, cbrt, PI } = Math,
    TAU = 2 * PI,
    clamp = G.clamp;
  const dice = s => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const LIN = Float64Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const hexOf = (L, a, b) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return (
      '#' +
      [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
      ]
        .map(v => {
          v = clamp(v, 0, 1);
          return round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
            .toString(16)
            .padStart(2, '0');
        })
        .join('')
    );
  };

  /* ---------- a picture that can be asked ---------- */
  function read(im) {
    // im: { data, width, height }; about 400 pixels on its longer side is enough
    const { width: w, height: h, data: d } = im,
      n = w * h,
      F = [0, 1, 2, 3].map(() => new Float32Array(n));
    for (let i = 0; i < n; i++) {
      const r = LIN[d[4 * i]],
        g = LIN[d[4 * i + 1]],
        b = LIN[d[4 * i + 2]],
        l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
        m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
        s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
        a = d[4 * i + 3] / 255;
      F[0][i] = a * (0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s);
      F[1][i] = a * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s);
      F[2][i] = a * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
      F[3][i] = a;
    }
    const W1 = w + 1,
      sums = F.map(f => {
        const S = new Float64Array(W1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let r = 0;
          for (let x = 0; x < w; x++) {
            r += f[y * w + x];
            S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1] + r;
          }
        }
        return S;
      }),
      P = { w, h, F, id: im.id };
    P.at = (x, y, r = 0.5) => {
      let x0 = clamp(round(x - r), 0, w - 1),
        x1 = clamp(round(x + r), x0 + 1, w),
        y0 = clamp(round(y - r), 0, h - 1),
        y1 = clamp(round(y + r), y0 + 1, h);
      if (x < -r - 1 || y < -r - 1 || x > w + r + 1 || y > h + r + 1) return [0, 0, 0, 0];
      const A = (x1 - x0) * (y1 - y0),
        v = sums.map(S => (S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) / A),
        a = v[3] || 1;
      return [v[0] / a, v[1] / a, v[2] / a, v[3]];
    }; // [lightness, two colour numbers, how solid], the mean of a square
    const H = new Float64Array(256);
    let all = 0;
    for (let i = 0; i < n; i++)
      if (F[3][i] > 0.5) {
        H[clamp(floor((F[0][i] / F[3][i]) * 255), 0, 255)]++;
        all++;
      }
    let s = 0;
    const C = H.map(v => (s += v) / (all || 1)),
      q = t => {
        let i = 0;
        while (i < 255 && C[i] < t) i++;
        return i / 255;
      },
      lo = q(0.02),
      hi = max(lo + 0.06, q(0.98));
    P.all = all;
    P.tone = L => {
      const a = clamp((L - lo) / (hi - lo), 0, 1),
        i = clamp(L * 255, 0, 255);
      return 0.55 * a + 0.45 * C[floor(i)];
    };
    P.clear = all < n * 0.98; // 0 the darkest part of the picture, 1 the lightest
    return P;
  }
  function kinds_(P, k, seed = 5) {
    // the k colours that say most about the picture, the commonest first
    P.cols = P.cols || {};
    if (P.cols[k]) return P.cols[k];
    const n = P.w * P.h,
      st = max(1, floor(n / 6000)),
      S = [];
    for (let i = 0; i < n; i += st)
      if (P.F[3][i] > 0.5)
        S.push([P.F[0][i] / P.F[3][i], (1.35 * P.F[1][i]) / P.F[3][i], (1.35 * P.F[2][i]) / P.F[3][i]]);
    if (!S.length) S.push([0.5, 0, 0]);
    const r = dice(seed),
      d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2,
      C = [S[floor(r() * S.length)]],
      D = S.map(s => d2(s, C[0]));
    while (C.length < k) {
      let t = 0;
      for (const v of D) t += v;
      if (t < 1e-7) break;
      let z = r() * t,
        i = 0;
      while (i < S.length - 1 && (z -= D[i]) > 0) i++;
      C.push(S[i]);
      for (let j = 0; j < S.length; j++) D[j] = min(D[j], d2(S[j], S[i]));
    }
    let count;
    for (let t = 0; t < 14; t++) {
      const Q = C.map(() => [0, 0, 0, 0]);
      for (const s of S) {
        let b = 0,
          e = 9;
        for (let i = 0; i < C.length; i++) {
          const v = d2(s, C[i]);
          if (v < e) {
            e = v;
            b = i;
          }
        }
        const q = Q[b];
        q[0] += s[0];
        q[1] += s[1];
        q[2] += s[2];
        q[3]++;
      }
      count = Q.map(q => q[3]);
      Q.forEach((q, i) => {
        if (q[3]) C[i] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]];
      });
    }
    const O = C.map((c, i) => ({ lab: [c[0], c[1] / 1.35, c[2] / 1.35], n: count[i] }))
        .filter(c => c.n)
        .sort((a, b) => b.n - a.n),
      hex = O.map(c => hexOf(...c.lab));
    return (P.cols[k] = { lab: O.map(c => c.lab), hex, share: O.map(c => c.n / S.length) });
  }
  function view(P, R, o) {
    // where a point of the page falls in the picture: it covers the shape, however long either is
    const b = R.box,
      z = o.zoom || 1,
      k = 1 / (max((b[2] - b[0]) / P.w, (b[3] - b[1]) / P.h) * z),
      hw = ((b[2] - b[0]) / 2) * k,
      hh = ((b[3] - b[1]) / 2) * k,
      cx = P.w / 2 + (o.x || 0) * max(0, P.w / 2 - hw),
      cy = P.h / 2 + (o.y || 0) * max(0, P.h / 2 - hh),
      mx = (b[0] + b[2]) / 2,
      my = (b[1] + b[3]) / 2;
    return { k, hw, hh, cx, cy, to: (x, y) => [cx + (x - mx) * k, cy + (y - my) * k] };
  }
  function painter(P, V, q) {
    // which ink a place gets.  q: { own, n, pal }: its own colours, or the colours of a set in the order of their lightness
    if (q.own) {
      const C = kinds_(P, q.n),
        memo = new Map();
      return {
        own: C.hex,
        ink: (x, y, r) => {
          const [u, v] = V.to(x, y),
            s = P.at(u, v, r * V.k);
          if (s[3] < 0.5) return 0;
          const key = ((s[0] * 60) | 0) * 4096 + (((s[1] + 0.5) * 60) | 0) * 64 + (((s[2] + 0.5) * 60) | 0);
          let b = memo.get(key);
          if (b == null) {
            let e = 9;
            C.lab.forEach((c, i) => {
              const d = (s[0] - c[0]) ** 2 + 1.8 * ((s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2);
              if (d < e) {
                e = d;
                b = i + 1;
              }
            });
            memo.set(key, b);
          }
          return b;
        },
      };
    }
    const L = q.pal
        .slice(0, 7)
        .map((c, i) => [CO.lab(c)[0], i])
        .sort((a, b) => a[0] - b[0])
        .map(p => p[1]),
      mix = q.solid ? L.filter(i => i) : L;
    return {
      own: null,
      ink: (x, y, r) => {
        const [u, v] = V.to(x, y),
          s = P.at(u, v, r * V.k);
        return s[3] < 0.5 ? 0 : mix[min(mix.length - 1, floor(P.tone(s[0]) * mix.length))];
      },
    };
  }
  const cover = (P, V, q) => {
    const g = CO.lab(q.pal[0])[0],
      light = g > 0.5;
    return (x, y, r) => {
      const [u, v] = V.to(x, y),
        s = P.at(u, v, r * V.k);
      if (s[3] < 0.5) return 0;
      const t = P.tone(s[0]);
      return light ? 1 - t : t;
    };
  }; // how much of a place is covered with ink, against a light or a dark ground

  /* ---------- which way the picture runs ---------- */
  function flow(P) {
    // the direction along the edges, and how sure it is, on a grid of 4 pixels
    if (P.flow) return P.flow;
    const st = 3,
      w = ceil(P.w / st),
      h = ceil(P.h / st),
      T = [0, 1, 2].map(() => new Float32Array(w * h));
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = (i + 0.5) * st,
          y = (j + 0.5) * st,
          a = P.at(x + 3, y, 2.5),
          b = P.at(x - 3, y, 2.5),
          c = P.at(x, y + 3, 2.5),
          d = P.at(x, y - 3, 2.5);
        for (let k = 0; k < 3; k++) {
          const gx = a[k] - b[k],
            gy = c[k] - d[k],
            z = k ? 2 : 1;
          T[0][j * w + i] += z * gx * gx;
          T[1][j * w + i] += z * gy * gy;
          T[2][j * w + i] += z * gx * gy;
        }
      }
    const soft = f => {
        const r = 2,
          o = new Float32Array(w * h),
          q = new Float32Array(w * h);
        for (let t = 0; t < 2; t++) {
          for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
              let s = 0;
              for (let k = -r; k <= r; k++) s += f[j * w + clamp(i + k, 0, w - 1)];
              o[j * w + i] = s / 5;
            }
          for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
              let s = 0;
              for (let k = -r; k <= r; k++) s += o[clamp(j + k, 0, h - 1) * w + i];
              q[j * w + i] = s / 5;
            }
          f = q.slice();
        }
        return f;
      },
      S = T.map(soft);
    const wave = (x, y) =>
      1.1 * sin(x * 0.017 + 1.3 * sin(y * 0.011)) + 0.9 * cos(y * 0.021 - 0.7 * sin(x * 0.013)) + 0.4;
    return (P.flow = (x, y) => {
      const i = clamp(floor(x / st), 0, w - 1),
        j = clamp(floor(y / st), 0, h - 1),
        k = j * w + i,
        a = S[0][k],
        b = S[1][k],
        c = S[2][k],
        sure = hypot(a - b, 2 * c),
        g = atan2(2 * c, a - b) / 2 + PI / 2,
        z = clamp(sure / 0.0016, 0, 1),
        q = wave(x, y);
      return [atan2(z * sin(2 * g) + (1 - z) * sin(2 * q), z * cos(2 * g) + (1 - z) * cos(2 * q)) / 2, z];
    });
  }

  /* ---------- made again ---------- */
  const mids = R => [(R.box[0] + R.box[2]) / 2, (R.box[1] + R.box[3]) / 2],
    disc = (x, y, r, n = max(8, min(28, round(5 + r * 1.6)))) =>
      Array.from({ length: n }, (_, i) => [x + r * cos((i / n) * TAU), y + r * sin((i / n) * TAU)]),
    box4 = (x, y, a, b, g = 0) => {
      const c = cos(g),
        s = sin(g);
      return [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
      ].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
    };
  const inside = (R, x, y, r) => R.d(x, y) > -r,
    far = R => hypot(R.box[2] - R.box[0], R.box[3] - R.box[1]) / 2,
    area = R => (R.box[2] - R.box[0]) * (R.box[3] - R.box[1]),
    order = (R, x, y) => {
      const m = mids(R);
      return hypot(x - m[0], y - m[1]) / far(R);
    };
  function ribbons(path, thick, ink, least) {
    // a line that swells with the picture, cut where its colour changes
    const items = [];
    let A = [],
      B = [],
      c = -1;
    const n = path.length,
      end = () => {
        if (A.length > 1 && c > 0) items.push({ P: [[...A, ...B.reverse()]], c, o: A.o });
        A = [];
        B = [];
      };
    for (let i = 0; i < n; i++) {
      const p = path[i],
        a = path[max(0, i - 1)],
        b = path[min(n - 1, i + 1)],
        l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
        u = -(b[1] - a[1]) / l,
        v = (b[0] - a[0]) / l,
        t = p[2] === 0 ? 0 : thick(p[0], p[1]),
        k = t < least ? 0 : ink(p[0], p[1]);
      const add = () => {
        A.push([p[0] + (u * t) / 2, p[1] + (v * t) / 2]);
        B.push([p[0] - (u * t) / 2, p[1] - (v * t) / 2]);
      };
      if (k != c) {
        if (c > 0 && k > 0) add();
        end();
        c = k;
        if (k > 0) A.o = p[3] || 0;
      }
      if (k > 0) add();
    }
    end();
    return items;
  }
  function hilbert(n) {
    const O = [];
    const go = (x, y, ax, ay, bx, by) => {
      const w = abs(ax + ay),
        h = abs(bx + by),
        dax = Math.sign(ax),
        day = Math.sign(ay),
        dbx = Math.sign(bx),
        dby = Math.sign(by);
      if (h == 1) {
        for (let i = 0; i < w; i++) {
          O.push([x, y]);
          x += dax;
          y += day;
        }
        return;
      }
      if (w == 1) {
        for (let i = 0; i < h; i++) {
          O.push([x, y]);
          x += dbx;
          y += dby;
        }
        return;
      }
      let ax2 = Math.trunc(ax / 2),
        ay2 = Math.trunc(ay / 2),
        bx2 = Math.trunc(bx / 2),
        by2 = Math.trunc(by / 2);
      const w2 = abs(ax2 + ay2),
        h2 = abs(bx2 + by2);
      if (2 * w > 3 * h) {
        if (w2 % 2 && w > 2) {
          ax2 += dax;
          ay2 += day;
        }
        go(x, y, ax2, ay2, bx, by);
        go(x + ax2, y + ay2, ax - ax2, ay - ay2, bx, by);
      } else {
        if (h2 % 2 && h > 2) {
          bx2 += dbx;
          by2 += dby;
        }
        go(x, y, bx2, by2, ax2, ay2);
        go(x + bx2, y + by2, ax, ay, bx - bx2, by - by2);
        go(x + (ax - dax) + (bx2 - dbx), y + (ay - day) + (by2 - dby), -bx2, -by2, -(ax - ax2), -(ay - ay2));
      }
    };
    const [w, h] = n;
    if (w >= h) go(0, 0, w, 0, 0, h);
    else go(0, 0, 0, h, w, 0);
    return O;
  } // a walk that visits every square of a sheet and always steps to a neighbour
  function stipple(R, f, count, seed) {
    // dots that lie closer where there is more to cover, in an order that is already short
    const b = R.box,
      w = b[2] - b[0],
      h = b[3] - b[1],
      st = max(1.2, sqrt((w * h) / count) / 3.2),
      nw = ceil(w / st),
      nh = ceil(h / st),
      H = hilbert([nw, nh]),
      D = new Float32Array(nw * nh);
    let sum = 0;
    for (let j = 0; j < nh; j++)
      for (let i = 0; i < nw; i++) {
        const x = b[0] + (i + 0.5) * st,
          y = b[1] + (j + 0.5) * st;
        if (R.d(x, y) < 1.5) continue;
        const v = f(x, y, st);
        sum += D[j * nw + i] = 0.012 + v ** 2.2;
      }
    const each = sum / count,
      r = dice(seed),
      P = [];
    let e = r() * each;
    for (const [i, j] of H) {
      const v = D[j * nw + i];
      if (!v) continue;
      e += v;
      if (e >= each) {
        e -= each;
        P.push([b[0] + (i + 0.5) * st, b[1] + (j + 0.5) * st]);
        if (e > 2 * each) e = each;
      }
    }
    const cell = sqrt((w * h) / P.length) * 1.6,
      cw = ceil(w / cell) + 1,
      ch = ceil(h / cell) + 1;
    for (let t = 0; t < 7; t++) {
      const B = Array.from({ length: cw * ch }, () => []),
        S = P.map(() => [0, 0, 0]);
      P.forEach((p, i) =>
        B[clamp(floor((p[1] - b[1]) / cell), 0, ch - 1) * cw + clamp(floor((p[0] - b[0]) / cell), 0, cw - 1)].push(i),
      );
      for (let j = 0; j < nh; j++)
        for (let i = 0; i < nw; i++) {
          const v = D[j * nw + i];
          if (!v) continue;
          const x = b[0] + (i + 0.5) * st,
            y = b[1] + (j + 0.5) * st,
            u = floor((x - b[0]) / cell),
            q = floor((y - b[1]) / cell);
          let k = -1,
            m = 1e9;
          for (let ring = 1; ring < 7 && k < 0; ring += 2)
            for (let c = max(0, q - ring); c <= min(ch - 1, q + ring); c++)
              for (let a = max(0, u - ring); a <= min(cw - 1, u + ring); a++)
                for (const z of B[c * cw + a]) {
                  const e = (P[z][0] - x) ** 2 + (P[z][1] - y) ** 2;
                  if (e < m) {
                    m = e;
                    k = z;
                  }
                }
          if (k < 0) continue;
          const s = S[k];
          s[0] += v * x;
          s[1] += v * y;
          s[2] += v;
        }
      S.forEach((s, i) => {
        if (s[2]) P[i] = [s[0] / s[2], s[1] / s[2]];
      });
    }
    return P;
  }
  function shorter(P, ms = 500) {
    // a walk through all the dots that hardly crosses itself: swap two steps while that makes it shorter
    const n = P.length;
    if (n < 8) return P;
    const T = Int32Array.from({ length: n }, (_, i) => i),
      at = Int32Array.from(T),
      X = Float64Array.from(P, p => p[0]),
      Y = Float64Array.from(P, p => p[1]),
      d = (a, b) => hypot(X[a] - X[b], Y[a] - Y[b]),
      b = G.boxOf([P]),
      cell = sqrt(((b[2] - b[0]) * (b[3] - b[1])) / n) * 1.5 + 0.01,
      cw = floor((b[2] - b[0]) / cell) + 1,
      B = new Map(),
      key = (x, y) => floor((y - b[1]) / cell) * cw + floor((x - b[0]) / cell);
    P.forEach((p, i) => {
      const k = key(...p);
      if (!B.has(k)) B.set(k, []);
      B.get(k).push(i);
    });
    const near = P.map((p, i) => {
      const L = [],
        c = floor((p[1] - b[1]) / cell),
        a = floor((p[0] - b[0]) / cell);
      for (let r = 1; r < 5 && L.length < 7; r++) {
        L.length = 0;
        for (let v = c - r; v <= c + r; v++)
          for (let u = max(0, a - r); u <= min(cw - 1, a + r); u++)
            for (const z of B.get(v * cw + u) || []) if (z != i) L.push(z);
      }
      return L.sort((x, y) => d(i, x) - d(i, y)).slice(0, 7);
    });
    const turn = (i, j) => {
        let l = j - i + 1;
        if (l < 0) l += n;
        if (2 * l > n) {
          const t = i;
          i = (j + 1) % n;
          j = (t + n - 1) % n;
          l = n - l;
        }
        for (let k = l >> 1; k > 0; k--) {
          const a = T[i],
            c = T[j];
          T[i] = c;
          at[c] = i;
          T[j] = a;
          at[a] = j;
          i = i + 1 == n ? 0 : i + 1;
          j = j ? j - 1 : n - 1;
        }
      },
      t0 = Date.now();
    let any = true,
      rounds = 0;
    while (any && rounds++ < 40 && Date.now() - t0 < ms) {
      any = false;
      for (let a = 0; a < n; a++) {
        for (const dir of [1, 0]) {
          const i = at[a],
            s = T[(i + (dir ? 1 : n - 1)) % n],
            da = d(a, s);
          let done = false;
          for (const c of near[a]) {
            const g = da - d(a, c);
            if (g <= 1e-9) break;
            const j = at[c],
              e = T[(j + (dir ? 1 : n - 1)) % n];
            if (e == a || c == s) continue;
            if (g + d(c, e) - d(s, e) > 1e-7) {
              if (dir) turn((i + 1) % n, j);
              else turn(j, (i + n - 1) % n);
              any = done = true;
              break;
            }
          }
          if (done) break;
        }
      }
    }
    return Array.from(T, i => P[i]);
  }
  const MAKE = {
    dots(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        C = cover(P, V, q),
        s = q.size,
        r0 = s * (0.36 + 0.3 * q.w),
        g = (q.angle * PI) / 180,
        m = mids(R),
        f = far(R) + s,
        h = s * 0.866,
        items = [];
      for (let j = -ceil(f / h); j <= f / h; j++)
        for (let i = -ceil(f / s) - 1; i <= f / s + 1; i++) {
          const a = (i + (j % 2 ? 0.5 : 0)) * s,
            b = j * h,
            x = m[0] + a * cos(g) - b * sin(g),
            y = m[1] + a * sin(g) + b * cos(g);
          if (!inside(R, x, y, s * 0.6)) continue;
          const c = S.ink(x, y, s * 0.55),
            t = C(x, y, s * 0.55),
            r = r0 * (q.own ? 0.5 + 0.5 * sqrt(t) : sqrt(t));
          if (c && r > 0.35) items.push({ P: [disc(x, y, r)], c, o: order(R, x, y) });
        }
      return { items, own: S.own, what: ['Dots', items.length] };
    },
    lines(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        C = cover(P, V, q),
        s = q.size,
        m = mids(R),
        f = far(R) + s,
        g = (q.angle * PI) / 180,
        step = max(1.6, s * 0.22),
        items = [];
      let k = 0;
      const amp = q.wave * s * 2.2;
      for (let y = -f; y <= f; y += s, k++) {
        const L = [];
        for (let x = -f; x <= f; x += step) {
          const v = y + amp * sin((x / f) * PI * 5 + 1.1 * sin((y / f) * 2.2)),
            X = m[0] + x * cos(g) - v * sin(g),
            Y = m[1] + x * sin(g) + v * cos(g),
            on = inside(R, X, Y, s);
          L.push([X, Y, on ? 1 : 0, order(R, X, Y)]);
        }
        items.push(
          ...ribbons(
            L,
            (x, y) => s * (0.35 + 0.62 * q.w) * (0.08 + 1.25 * C(x, y, s * 0.45)),
            (x, y) => S.ink(x, y, s * 0.6),
            s * 0.05,
          ),
        );
      }
      return { items, own: S.own, what: ['Lines', k] };
    },
    spiral(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        C = cover(P, V, q),
        s = q.size,
        m = mids(R),
        f = far(R) + s,
        L = [];
      let a = 0.6;
      while ((s * a) / TAU < f) {
        const r = (s * a) / TAU,
          X = m[0] + r * cos(a),
          Y = m[1] + r * sin(a);
        L.push([X, Y, inside(R, X, Y, s) ? 1 : 0, r / f]);
        a += max(1.8, s * 0.22) / max(r, s * 0.4);
      }
      const items = ribbons(
        L,
        (x, y) => s * (0.35 + 0.62 * q.w) * (0.08 + 1.25 * C(x, y, s * 0.45)),
        (x, y) => S.ink(x, y, s * 0.6),
        s * 0.05,
      );
      return { items, own: S.own, what: ['Turns', round(f / s)] };
    },
    squares(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, q),
        s = q.size,
        b = R.box,
        nx = round((b[2] - b[0]) / s),
        ny = round((b[3] - b[1]) / s),
        x0 = (b[0] + b[2]) / 2 - (nx * s) / 2,
        y0 = (b[1] + b[3]) / 2 - (ny * s) / 2,
        items = [];
      for (let j = -1; j <= ny; j++) {
        const row = [];
        for (let i = -1; i <= nx + 1; i++) {
          const x = x0 + (i + 0.5) * s,
            y = y0 + (j + 0.5) * s;
          row.push(i <= nx && inside(R, x, y, s * 0.7) ? S.ink(x, y, s * 0.5) : 0);
        }
        for (let i = 0; i < row.length;) {
          const c = row[i];
          if (!c) {
            i++;
            continue;
          }
          let e = i + 1;
          if (q.draw == 'sq') while (e < row.length && row[e] == c && e - i < 6) e++;
          const X = x0 + (i - 1) * s,
            Y = y0 + j * s,
            o = order(R, X, Y);
          if (q.draw == 'sq')
            items.push({
              P: [
                [
                  [X, Y],
                  [X + (e - i) * s, Y],
                  [X + (e - i) * s, Y + s],
                  [X, Y + s],
                ],
              ],
              c,
              o,
            });
          else if (q.draw == 'x') {
            const d = s * 0.16;
            items.push(
              {
                L: [
                  [X + d, Y + d],
                  [X + s - d, Y + s - d],
                ],
                w: s * 0.25,
                c,
                o,
              },
              {
                L: [
                  [X + s - d, Y + d],
                  [X + d, Y + s - d],
                ],
                w: s * 0.25,
                c,
                o,
              },
            );
          } else items.push({ P: [disc(X + s / 2, Y + s / 2, s * 0.44)], c, o });
          i = e;
        }
      }
      return {
        items,
        own: S.own,
        tight: q.draw == 'sq',
        what: ['Squares', `${nx} by ${ny}`],
        grid: { s, x0, y0, nx, ny },
      };
    },
    strips(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        s = q.size,
        g = (q.angle * PI) / 180,
        m = mids(R),
        f = far(R) + s,
        n = ceil(f / s),
        items = [],
        w = s * (0.27 + 0.15 * q.w);
      for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
          const a = i * s,
            b = j * s,
            x = m[0] + a * cos(g) - b * sin(g),
            y = m[1] + a * sin(g) + b * cos(g);
          if (!inside(R, x, y, s)) continue;
          const c = S.ink(x, y, s * 0.6);
          if (!c) continue;
          const up = (i + j) % 2;
          items.push({ P: [box4(x, y, up ? w : s * 0.95 - w, up ? s * 0.95 - w : w, g)], c, o: order(R, x, y) });
        }
      return { items, own: S.own, what: ['Crossings', items.length] };
    },
    mosaic(P, R, q) {
      // tiles that turn with the edges of the picture and shuffle until they lie evenly (after Hausner)
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        F = flow(P),
        b = R.box,
        s = q.size,
        st = max(1.5, s / 5),
        w = ceil((b[2] - b[0]) / st),
        h = ceil((b[3] - b[1]) / st),
        r = dice(q.seed),
        Z = [];
      for (let j = 0, y = b[1] - s / 2; y < b[3] + s; y += s, j++)
        for (let x = b[0] - s / 2 + (j % 2 ? s / 2 : 0); x < b[2] + s; x += s)
          if (inside(R, x, y, s * 0.7)) Z.push([x + (r() - 0.5) * s * 0.3, y + (r() - 0.5) * s * 0.3]);
      const on = new Uint8Array(w * h),
        ang = (x, y) => F(...V.to(x, y))[0];
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) on[j * w + i] = inside(R, b[0] + (i + 0.5) * st, b[1] + (j + 0.5) * st, 1) ? 1 : 0;
      const cw = ceil((b[2] - b[0]) / s) + 5,
        ch = ceil((b[3] - b[1]) / s) + 5,
        X0 = b[0] - 2 * s,
        Y0 = b[1] - 2 * s;
      for (let t = 0; t < 9; t++) {
        const B = Array.from({ length: cw * ch }, () => []),
          A = Z.map(z => {
            const g = ang(...z);
            return [cos(g), sin(g)];
          }),
          M = Z.map(() => [0, 0, 0]);
        Z.forEach((z, i) =>
          B[clamp(floor((z[1] - Y0) / s), 0, ch - 1) * cw + clamp(floor((z[0] - X0) / s), 0, cw - 1)].push(i),
        );
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            if (!on[j * w + i]) continue;
            const x = b[0] + (i + 0.5) * st,
              y = b[1] + (j + 0.5) * st,
              u = floor((x - X0) / s),
              v = floor((y - Y0) / s);
            let k = -1,
              e = 1e9;
            for (let c = v - 1; c <= v + 1; c++)
              for (let a = u - 1; a <= u + 1; a++)
                for (const z of B[c * cw + a] || []) {
                  const dx = x - Z[z][0],
                    dy = y - Z[z][1],
                    p = abs(dx * A[z][0] + dy * A[z][1]),
                    o = abs(dy * A[z][0] - dx * A[z][1]),
                    d = max(p, o) + 0.15 * (p + o);
                  if (d < e) {
                    e = d;
                    k = z;
                  }
                }
            if (k < 0) continue;
            M[k][0] += x;
            M[k][1] += y;
            M[k][2]++;
          }
        M.forEach((m, i) => {
          if (m[2]) Z[i] = [m[0] / m[2], m[1] / m[2]];
        });
      }
      const a = s * (0.33 + 0.16 * q.w),
        items = [];
      for (const [x, y] of Z) {
        const c = S.ink(x, y, s * 0.5);
        if (c) items.push({ P: [box4(x, y, a, a, ang(x, y))], c, o: order(R, x, y) });
      }
      return { items, own: S.own, what: ['Tiles', items.length] };
    },
    glass(P, R, q) {
      // pieces that keep to the edges of the picture (after Achanta's superpixels), held by lead
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        b = R.box,
        st = 2,
        w = ceil((b[2] - b[0]) / st) + 1,
        h = ceil((b[3] - b[1]) / st) + 1,
        N = w * h,
        C = [0, 1, 2].map(() => new Float32Array(N)),
        on = new Uint8Array(N);
      for (let j = 0, k = 0; j < h; j++)
        for (let i = 0; i < w; i++, k++) {
          const [u, v] = V.to(b[0] + i * st, b[1] + j * st),
            s = P.at(u, v, 1.3);
          C[0][k] = s[0];
          C[1][k] = s[1];
          C[2][k] = s[2];
          on[k] = s[3] > 0.5 && inside(R, b[0] + i * st, b[1] + j * st, 3) ? 1 : 0;
        }
      const g = q.size / st,
        r = dice(q.seed),
        Z = [];
      for (let y = g / 2, j = 0; y < h; y += g * 0.87, j++)
        for (let x = g / 2 - (j % 2 ? g / 2 : 0); x < w + g / 2; x += g) {
          const X = clamp(x + (r() - 0.5) * g * 0.5, 0, w - 1),
            Y = clamp(y + (r() - 0.5) * g * 0.5, 0, h - 1),
            k = floor(Y) * w + floor(X);
          Z.push([X, Y, C[0][k], C[1][k], C[2][k]]);
        }
      const lab = new Int32Array(N).fill(-1),
        D = new Float32Array(N),
        z = 0.055 / g;
      for (let t = 0; t < 7; t++) {
        D.fill(1e9);
        Z.forEach((c, n) => {
          for (let j = max(0, floor(c[1] - g)); j <= min(h - 1, c[1] + g); j++)
            for (let i = max(0, floor(c[0] - g)); i <= min(w - 1, c[0] + g); i++) {
              const k = j * w + i;
              if (!on[k]) continue;
              const e =
                (C[0][k] - c[2]) ** 2 +
                (C[1][k] - c[3]) ** 2 +
                (C[2][k] - c[4]) ** 2 +
                z * z * ((i - c[0]) ** 2 + (j - c[1]) ** 2);
              if (e < D[k]) {
                D[k] = e;
                lab[k] = n;
              }
            }
        });
        const M = Z.map(() => [0, 0, 0, 0, 0, 0]);
        for (let k = 0; k < N; k++) {
          if (lab[k] < 0) continue;
          const m = M[lab[k]];
          m[0] += k % w;
          m[1] += floor(k / w);
          m[2] += C[0][k];
          m[3] += C[1][k];
          m[4] += C[2][k];
          m[5]++;
        }
        M.forEach((m, i) => {
          if (m[5]) Z[i] = m.slice(0, 5).map(v => v / m[5]);
        });
      }
      const seen = new Int32Array(N).fill(-1),
        parts = [];
      for (let k = 0; k < N; k++) {
        if (seen[k] >= 0 || lab[k] < 0) continue;
        const id = parts.length,
          Q = [k],
          l = lab[k];
        seen[k] = id;
        for (let t = 0; t < Q.length; t++) {
          const c = Q[t],
            x = c % w;
          for (const e of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w])
            if (e >= 0 && e < N && seen[e] < 0 && lab[e] == l) {
              seen[e] = id;
              Q.push(e);
            }
        }
        parts.push(Q);
      }
      const least = g * g * 0.16;
      for (let t = 0; t < 3; t++)
        parts.forEach((Q, id) => {
          if (!Q.length || Q.length >= least) return;
          const cnt = new Map();
          for (const c of Q) {
            const x = c % w;
            for (const e of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w])
              if (e >= 0 && e < N && seen[e] >= 0 && seen[e] != id) cnt.set(seen[e], (cnt.get(seen[e]) || 0) + 1);
          }
          const to = [...cnt].sort((a, b) => b[1] - a[1])[0];
          if (!to) return;
          for (const c of Q) seen[c] = to[0];
          parts[to[0]].push(...Q);
          parts[id] = [];
        });
      const items = [],
        lead = [];
      parts.forEach((Q, id) => {
        if (Q.length < 4) return;
        let x0 = w,
          x1 = 0,
          y0 = h,
          y1 = 0,
          sx = 0,
          sy = 0,
          m = [0, 0, 0];
        for (const c of Q) {
          const x = c % w,
            y = floor(c / w);
          x0 = min(x0, x);
          x1 = max(x1, x);
          y0 = min(y0, y);
          y1 = max(y1, y);
          sx += x;
          sy += y;
          for (let i = 0; i < 3; i++) m[i] += C[i][c];
        }
        const p = 3,
          W2 = x1 - x0 + 1 + 2 * p,
          H2 = y1 - y0 + 1 + 2 * p,
          F = new Float32Array(W2 * H2),
          E = new Float32Array(W2 * H2);
        for (let j = 0; j < H2; j++)
          for (let i = 0; i < W2; i++) {
            const x = i + x0 - p,
              y = j + y0 - p,
              cx = clamp(x, 0, w - 1),
              cy = clamp(y, 0, h - 1);
            F[j * W2 + i] = seen[cy * w + cx] == id ? 1 : 0;
          }
        for (let t = 0; t < 2; t++) {
          for (let j = 0; j < H2; j++)
            for (let i = 0; i < W2; i++) {
              let s = 0;
              for (let v = -1; v <= 1; v++)
                for (let u = -1; u <= 1; u++) s += F[clamp(j + v, 0, H2 - 1) * W2 + clamp(i + u, 0, W2 - 1)];
              E[j * W2 + i] = s / 9;
            }
          F.set(E);
        }
        const L = G.trace(F, W2, H2, 0.5, b[0] + (x0 - p) * st, b[1] + (y0 - p) * st, st)
          .filter(P => P.length > 5)
          .map(P => G.thin(P, 0.5));
        if (!L.length) return;
        const X = b[0] + (sx / Q.length) * st,
          Y = b[1] + (sy / Q.length) * st,
          o = order(R, X, Y);
        let c = S.near ? 0 : S.ink(X, Y, q.size * 0.3);
        if (q.own) {
          const K = kinds_(P, q.n),
            a = m.map(v => v / Q.length);
          let e = 9;
          K.lab.forEach((k, i) => {
            const d = (a[0] - k[0]) ** 2 + 1.8 * ((a[1] - k[1]) ** 2 + (a[2] - k[2]) ** 2);
            if (d < e) {
              e = d;
              c = i + 1;
            }
          });
        }
        if (!c) return;
        items.push({ P: L, c, o, seal: 1.4 });
        for (const P of L) lead.push({ L: P, closed: true, w: 1.2 + 4.6 * q.w, c: 0, o });
      });
      if (q.own) for (const l of lead) l.c = S.own.length + 1;
      return { items: [...items, ...lead], own: S.own && [...S.own, '#171b20'], what: ['Pieces', items.length] };
    },
    strokes(P, R, q) {
      // a brush that goes over the picture three times, each time finer, along whatever it finds (after Hertzmann)
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        F = flow(P),
        r = dice(q.seed),
        items = [],
        base = max(q.size, sqrt(area(R) / 5200)),
        b = R.box;
      for (const [k, part] of [
        [2.5, 1],
        [1.45, 0.8],
        [0.8, 0.62],
      ]) {
        const s = base * k,
          L = [];
        for (let y = b[1] - s; y < b[3] + s; y += s * 0.78)
          for (let x = b[0] - s; x < b[2] + s; x += s * 0.78) {
            let X = x + (r() - 0.5) * s * 0.8,
              Y = y + (r() - 0.5) * s * 0.8;
            if (!inside(R, X, Y, s)) continue;
            const [u, v] = V.to(X, Y),
              sure = F(u, v)[1];
            if (k < 2 && r() > part * (0.16 + sure)) continue;
            const c = S.ink(X, Y, s * 0.4);
            if (!c) continue;
            const len = s * (1.6 + 1.7 * r()) * (0.6 + q.wave),
              pts = [];
            for (const d of [-1, 1]) {
              let p = [X, Y],
                g0 = null;
              const half = [];
              for (let i = 0; i < 4; i++) {
                let g = F(...V.to(...p))[0];
                if (g0 != null && cos(g - g0) < 0) g += PI;
                g0 = g;
                p = [p[0] + ((d * len) / 8) * cos(g), p[1] + ((d * len) / 8) * sin(g)];
                half.push(p);
              }
              if (d < 0) pts.push(...half.reverse(), [X, Y]);
              else pts.push(...half);
            }
            L.push({ L: pts, w: s * (0.3 + 0.5 * q.w), c, k: r() });
          }
        L.sort((a, b) => a.k - b.k);
        items.push(...L);
      }
      items.forEach((i, n) => (i.o = (n / items.length) * 0.97));
      return { items, own: S.own, what: ['Strokes', items.length] };
    },
    line(P, R, q) {
      const V = view(P, R, q),
        S = painter(P, V, { ...q, solid: true }),
        C = cover(P, V, q),
        n = clamp(round((area(R) / (q.size * q.size)) * 0.8), 200, q.quick ? 1400 : 6500),
        D = shorter(
          stipple(R, (x, y, r) => C(x, y, r), n, q.seed),
          q.quick ? 90 : 650,
        );
      let L = D.slice();
      for (let t = 0; t < 2; t++)
        L = L.flatMap((p, i) => {
          const a = L[(i + 1) % L.length],
            k = 0.27 * (1 - 0.4 * t);
          return [
            [p[0] + (a[0] - p[0]) * k, p[1] + (a[1] - p[1]) * k],
            [a[0] - (a[0] - p[0]) * k, a[1] - (a[1] - p[1]) * k],
          ];
        });
      const w = 0.6 + q.w * q.size * 0.5;
      let items = [{ L, w, c: 1, closed: true, o: 0 }];
      if (q.own) {
        items = [];
        let c = -1,
          run = null;
        L.forEach((p, i) => {
          const k = i % 6 && run ? c : S.ink(p[0], p[1], q.size * 0.8) || 1;
          if (k != c) {
            if (run) run.L.push(p);
            run = { L: [p], w, c: k, o: i / L.length };
            items.push(run);
            c = k;
          } else run.L.push(p);
        });
        run.L.push(L[0]);
      }
      return { items, own: S.own, one: true, what: ['Bends in the line', D.length] };
    },
  };
  const remake = (kind, P, R, q) => MAKE[kind](P, R, q);

  /* ---------- laid out again and again ---------- */
  function domain(name, size) {
    // the piece of the plane from which a group makes everything: all points nearer to one spot than to any of its copies
    const F = W.frameOf(name, size),
      all = [];
    for (const m of F.moves)
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++)
          all.push([m[0], m[1], m[2], m[3], m[4] + i * F.a[0] + j * F.b[0], m[5] + i * F.a[1] + j * F.b[1]]);
    let p = null,
      best = 0;
    for (let v = 0.04; v < 1; v += 0.057)
      for (let u = 0.031; u < 1; u += 0.053) {
        const c = [u * F.a[0] + v * F.b[0], u * F.a[1] + v * F.b[1]];
        let d = 1e9;
        for (const m of all) {
          const q = W.move(m, c),
            e = hypot(q[0] - c[0], q[1] - c[1]);
          if (e < 1e-6) continue;
          if (e < d) d = e;
        }
        const own = all.filter(m => {
          const q = W.move(m, c);
          return hypot(q[0] - c[0], q[1] - c[1]) < 1e-6;
        }).length;
        if (own == 1 && d > best * 1.0001) {
          best = d;
          p = c;
        }
      }
    const s = 3 * size;
    let P = [
      [p[0] - s, p[1] - s],
      [p[0] + s, p[1] - s],
      [p[0] + s, p[1] + s],
      [p[0] - s, p[1] + s],
    ];
    for (const m of all) {
      const q = W.move(m, p),
        n = [q[0] - p[0], q[1] - p[1]];
      if (hypot(...n) < 1e-6) continue;
      const t = (q[0] * q[0] + q[1] * q[1] - p[0] * p[0] - p[1] * p[1]) / 2,
        f = z => z[0] * n[0] + z[1] * n[1] - t,
        O = [];
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length],
          u = f(a),
          v = f(b);
        if (u <= 1e-9) O.push(a);
        if ((u < -1e-9 && v > 1e-9) || (u > 1e-9 && v < -1e-9)) {
          const k = u / (u - v);
          O.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
        }
      });
      P = O;
    }
    return { a: F.a, b: F.b, moves: F.moves, P, p };
  }
  function crop(P, D, o) {
    // which part of the picture lies in that piece: a scale and a middle, never outside the picture
    const b = G.boxOf([D.P]),
      w = b[2] - b[0],
      h = b[3] - b[1],
      k = (min(P.w / w, P.h / h) / (o.zoom || 1)) * 0.995,
      hw = (w * k) / 2,
      hh = (h * k) / 2;
    return {
      k,
      cx: P.w / 2 + (o.x || 0) * max(0, P.w / 2 - hw),
      cy: P.h / 2 + (o.y || 0) * max(0, P.h / 2 - hh),
      mx: (b[0] + b[2]) / 2,
      my: (b[1] + b[3]) / 2,
      hw,
      hh,
    };
  }

  /* ---------- figures of any other pattern, coloured place by place ---------- */
  function tint(P, R, items, q) {
    const V = view(P, R, q),
      S = painter(P, V, { ...q, solid: true });
    return {
      own: S.own,
      items: items.map(i => {
        if ((!i.c && i.c !== 0) || i.skin) return i;
        const L = i.P ? i.P[0] : i.L;
        let x = 0,
          y = 0;
        for (const p of L) {
          x += p[0];
          y += p[1];
        }
        x /= L.length;
        y /= L.length;
        const b = G.boxOf([L]),
          r = clamp(max(b[2] - b[0], b[3] - b[1]) / 3, 1.5, 24);
        return { ...i, c: S.ink(x, y, r) || 0 };
      }),
    };
  }

  /* ---------- a shape out of the dark or the light parts ---------- */
  function part(P, how, flip) {
    const A = new Uint8Array(P.w * P.h);
    for (let y = 0; y < P.h; y++)
      for (let x = 0; x < P.w; x++) {
        const s = P.at(x + 0.5, y + 0.5, 1.6),
          t = s[3] < 0.5 ? (flip ? 0 : 1) : P.tone(s[0]),
          v = flip ? t - (1 - how) : how - t;
        A[y * P.w + x] = clamp(127.5 + 900 * v, 0, 255) * (s[3] < 0.5 ? 0 : 1);
      }
    return A;
  }
  const O = {
    read,
    colours: kinds_,
    view,
    painter,
    flow,
    remake,
    KINDS: Object.keys(MAKE),
    domain,
    crop,
    tint,
    part,
    stipple,
    shorter,
    hilbert,
    hexOf,
  };
  if (node) module.exports = O;
  else root.Picture = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
