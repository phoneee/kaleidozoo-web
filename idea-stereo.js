/* Idea: a shape or a word hidden in depth, in one single picture (an autostereogram).
   Source: H. W. Thimbleby, S. Inglis and I. H. Witten, Displaying 3D images: algorithms for single-image random-dot stereograms, IEEE Computer 27 (10), 1994.
   How: a point at depth z is seen by both eyes in two places that lie sep(z) apart, so those two places must have the same colour.
   Go along every row, tie each such pair, and give the free places the colour of a texture. The shape is nowhere drawn: only the distances know it. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('../region.js') : root.Region,
    SO = node ? require('../solids.js') : root.Solids,
    PA = node ? require('../phase.js') : root.Phase,
    FG = node ? require('../figures.js') : root.Figures,
    W_ = node ? require('../repeats.js') : root.Repeats;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, PI } = Math,
    TAU = 2 * PI,
    mod = (a, n) => ((a % n) + n) % n,
    clamp = G.clamp;
  const MU = 0.42; // how much of the way to the eyes the nearest point may come
  const hash = (x, y, s) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 ^ 0x3c6ef372);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* ---------- how deep: 0 is the far wall, 1 the nearest point ---------- */
  function relief(kind, R, p) {
    const b = R.box,
      m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    if (R.page) {
      // nothing chosen yet: something round to practise on
      const r0 = min(b[2] - b[0], b[3] - b[1]) * 0.36,
        o = (x, y) => hypot(x - m[0], y - m[1]) / r0;
      return {
        puff: (x, y) => sqrt(max(0, 1 - o(x, y) ** 2)),
        flat: (x, y) => (o(x, y) < 1 && o(x, y) > 0.5 ? 1 : 0),
        steps: (x, y) => clamp(ceil((1 - max(abs(x - m[0]), abs(y - m[1])) / r0) * p.steps), 0, p.steps) / p.steps,
        waves: (x, y) => 0.5 + 0.5 * cos(o(x, y) * p.steps * PI) * Math.exp(-0.35 * o(x, y) ** 2),
        bowl: (x, y) => 1 - sqrt(max(0, 1 - (o(x, y) / 1.05) ** 2)),
      }[kind];
    }
    const deep = max(4, G.depth(R)),
      g = min(deep, G.girth(R) * 1.1);
    return {
      flat: (x, y) => (R.d(x, y) > 0 ? 1 : 0),
      puff: (x, y) => {
        const d = R.d(x, y);
        return d <= 0 ? 0 : 0.45 + 0.55 * sqrt(max(0, 1 - (1 - min(1, d / g)) ** 2));
      },
      steps: (x, y) => {
        const d = R.d(x, y);
        return d <= 0 ? 0 : min(p.steps, 1 + floor((d / g) * p.steps)) / p.steps;
      },
      waves: (x, y) => {
        const d = R.d(x, y),
          w = max(26, (b[2] - b[0]) / 10);
        return d > 0 ? 1 : 0.32 + 0.3 * cos((-d / w) * p.steps * 0.6);
      },
      bowl: (x, y) => {
        const d = R.d(x, y);
        return d <= 0 ? 1 : 0.5 - 0.5 * sqrt(max(0, 1 - (1 - min(1, d / g)) ** 2));
      },
    }[kind];
  }

  // what stands behind: 0 the far wall, 1 the most that a background may come forward.  x and y run from -1 to 1, t is where a wave is
  // Ripples, waves and sea floor after BACKDROPS in KilledByAPixel/stereogram (MIT, see THIRD_PARTY.md)
  const BACK = {
    dunes: (x, y, t) => 0.5 + 0.5 * cos(7 * y + 2 * sin(3 * x + t) - t),
    cushions: (x, y, t) => 0.5 + 0.5 * cos(6 * x + t) * cos(6 * y - t),
    petals: (x, y, t) => {
      const r = hypot(x, y);
      return 0.5 + 0.5 * cos(10 * r + min(1, r * r * 4) * cos(6 * Math.atan2(y, x) - t));
    },
    bowl: (x, y) => 1 - Math.exp(-0.55 * (x * x + y * y)),
    dome: (x, y) => Math.exp(-0.7 * (x * x + y * y)),
    rings: (x, y, t) => 0.5 + (0.5 * cos(hypot(x, y) * 9 - t)) / (1 + 0.35 * hypot(x, y)),
    waves: (x, y, t) => 0.5 + 0.3 * sin(y * 5 + 1.2 * sin(x * 1.7) + t) + 0.2 * sin(x * 3.1 + y * 1.5 + 1 + t),
    sea: (x, y, t) => {
      const f = clamp((y + 0.1) / 1.1, 0, 1);
      return (
        f * f * (3 - 2 * f) * (0.84 + 0.1 * sin(x * 4 + 2 * sin(y * 3)) + 0.06 * sin(y * 15 + 2 * sin(x * 2.3) + t))
      );
    },
    slope: (x, y) => clamp(0.5 + 0.5 * y, 0, 1),
    stairs: (x, y) => clamp(floor((0.5 + 0.5 * y) * 5) / 4, 0, 1),
    wall: (x, y) => {
      // Measure both distances in scene units so the bevel is equally
      // wide on every side. Sharp steps used to hide narrow mortar lines.
      const odd = mod(floor(y * 3), 2),
        dy = 0.5 - abs(mod(y * 3, 1) - 0.5),
        dx = 0.5 - abs(mod(x * 1.6 + odd * 0.5, 1) - 0.5);
      return (odd ? 0.5 : 1) * clamp((min(dx / 1.6, dy / 3) - 0.018) / 0.055, 0, 1);
    },
  };
  /* ---------- soft blobs: each is a hill, and where hills meet they add up and melt together ---------- */
  // After P. Bourke, Implicit surfaces (it follows J. F. Blinn, 1982, which we could not open); the hill (1 - d²)³ is our own choice.
  // -> [[x, y, r]] about the middle of the box, where half of its short side is 1.  p.at: 'seed|x,y x,y', where a hand has put them
  function blobs(q, R, box, turn = 0) {
    const p = q.p,
      half = min(box[2] - box[0], box[3] - box[1]) / 2,
      m = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
      w = (box[2] - box[0]) / 2 / half,
      h = (box[3] - box[1]) / 2 / half,
      n = p.many,
      size = i => (p.big * (R.page ? sqrt(w * h) : 0.6) * // beside a shape they are drops
         (0.75 + 0.6 * hash(i, 1, q.seed)) * 0.62) / sqrt(n),
      [seed, list = ''] = p.at.split('|'),
      put = +seed === q.seed ? list.split(' ').map(v => v.split(',').map(Number)) : [],
      L = [];
    for (let i = 0; i < n; i++) {
      const r = size(i);
      let best = put[i];
      if (!best || best.length != 2 || !best.every(Number.isFinite)) {
        // of some places take the one that is farthest from the others, and near the shape if there is one
        let top = -Infinity;
        for (let t = 0; t < 14; t++) {
          const v = [
              (2 * hash(i, 2 * t + 5, q.seed) - 1) * max(0, w - r - 0.12),
              (2 * hash(i, 2 * t + 6, q.seed) - 1) * max(0, h - r - 0.12),
            ],
            far = L.reduce((a, b) => min(a, hypot(v[0] - b[0], v[1] - b[1]) - 0.75 * (r + b[2])), 1),
            d = R.page ? 0 : R.d(m[0] + v[0] * half, m[1] + v[1] * half) / half + 0.4 * r,
            good = min(far, 0.2) - 1.2 * abs(d);
          if (good > top) {
            top = good;
            best = v;
          }
        }
      }
      L.push([clamp(best[0], -w, w), clamp(best[1], -h, h), r]);
    }
    // like wax in a lamp: slowly up and down, and back where they were after one turn
    if (turn)
      L.forEach((b, i) => {
        const a = TAU * hash(i, 2, q.seed),
          c = TAU * hash(i, 3, q.seed);
        b[0] += 0.1 * (sin(turn + a) - sin(a));
        b[1] += (0.16 + 0.16 * hash(i, 4, q.seed)) * (sin(turn + c) - sin(c));
      });
    return L;
  }
  const RIM = 0.2, // how high the hills must stand together to be a surface
    REACH = 1 / sqrt(1 - Math.cbrt(RIM)); // so far, in radii, a hill goes on below it
  function melted(q, R, box, turn) {
    const half = min(box[2] - box[0], box[3] - box[1]) / 2,
      m = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
      L = blobs(q, R, box, turn).map(b => [m[0] + b[0] * half, m[1] + b[1] * half, (b[2] * half * REACH) ** 2]),
      g = R.page ? 0 : max(8, 0.7 * min(G.depth(R), G.girth(R) * 1.1)),
      edge = 0.4171, // where a³(4 - 3a) is RIM
      wide = (g * edge) / (1 - edge);
    return (x, y) => {
      let v = 0;
      if (g) {
        // the shape is a hill of its own, level on top, or the middle line of the shape would stand out as a ridge
        const a = clamp((R.d(x, y) + wide) / (wide + g), 0, 1);
        v = a * a * a * (4 - 3 * a);
      }
      for (const b of L) {
        const a = 1 - ((x - b[0]) ** 2 + (y - b[1]) ** 2) / b[2];
        if (a > 0) v += a * a * a;
      }
      // round at the rim, and never quite level on top
      return v <= RIM ? 0 : sqrt(1 - Math.exp(-2.2 * (v - RIM)));
    };
  }
  /* ---------- a pond that can be touched ---------- */
  // the rings of 'waves', more of them round every drop, and all of them running outward. splash: 0..1, the last drop has just fallen
  function pond(q, R, box, turn, splash, n) {
    const p = q.p,
      half = min(box[2] - box[0], box[3] - box[1]) / 2,
      m = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
      b = R.box,
      c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
      r0 = min(b[2] - b[0], b[3] - b[1]) * 0.36,
      w = max(26, (b[2] - b[0]) / 10),
      long = R.page ? (2 * r0) / p.steps : (TAU * w) / (0.6 * p.steps), // from ring to ring
      L = drops(q, R, box).map(v => [m[0] + v[0] * half, m[1] + v[1] * half]),
      soft = v => (L.length ? Math.tanh(1.2 * v) : v),
      e = R.step,
      // a region knows its distances only near by. Farther out the way to that place is added, or the rings would break off in a frame
      away = (x, y) => {
        const u = clamp(x, R.x0 + e, R.x0 + (R.w - 3) * e),
          v = clamp(y, R.y0 + e, R.y0 + (R.h - 3) * e);
        return R.d(u, v) - hypot(x - u, y - v);
      };
    // the rings of the drops are smooth: they are worked out on a net and read between its knots
    const g = (2 * half) / n,
      nw = ceil((box[2] - box[0]) / g) + 2,
      net = new Float32Array(L.length ? nw * (ceil((box[3] - box[1]) / g) + 2) : 0);
    L.forEach((a, i) => {
      const falls = splash < 1 && i == L.length - 1;
      for (let e = 0; e < net.length; e++) {
        const r = hypot(box[0] + (e % nw) * g - a[0], box[1] + floor(e / nw) * g - a[1]) / long;
        if (r > 4.5) continue; // nothing is left of it here
        const t = falls ? clamp(7 * splash - r, 0, 1) : 1;
        net[e] -= (falls ? 2 - splash : 1) * t * t * (3 - 2 * t) * cos(TAU * (r - (falls ? 3 * splash : 0)) - turn) * Math.exp(-0.3 * r * r);
      }
    });
    return (x, y) => {
      const d = R.page ? 0 : away(x, y);
      if (d > 0) return 1;
      const o = hypot(x - c[0], y - c[1]) / r0;
      let v = R.page ? cos(o * p.steps * PI - turn) * Math.exp(-0.35 * o * o) : cos((-d / w) * p.steps * 0.6 - turn);
      if (L.length) {
        const u = clamp((x - box[0]) / g, 0, nw - 1.001),
          t = clamp((y - box[1]) / g, 0, net.length / nw - 1.001),
          i = floor(u),
          k = floor(t) * nw + i,
          a = u - i,
          b = t - floor(t);
        // a drop is louder than the rings that were there
        v = 0.4 * v + (net[k] * (1 - a) + net[k + 1] * a) * (1 - b) + (net[k + nw] * (1 - a) + net[k + nw + 1] * a) * b;
      }
      return R.page ? 0.5 + 0.5 * soft(v) : 0.32 + 0.3 * soft(v);
    };
  }
  const drops = (q, R, box) => (q.p.drops ? blobs({ ...q, p: { ...q.p, many: q.p.drops, big: 1 } }, R, box) : []),
    DROPS = 5;
  function dropped(q, p, dx, dy, at, R, box) {
    // one more, where the hand is; the oldest makes room
    const h = min(box[2] - box[0], box[3] - box[1]) / 2,
      x = clamp((at[0] + dx - (box[0] + box[2]) / 2) / h, (box[0] - box[2]) / 2 / h, (box[2] - box[0]) / 2 / h),
      y = clamp((at[1] + dy - (box[1] + box[3]) / 2) / h, (box[1] - box[3]) / 2 / h, (box[3] - box[1]) / 2 / h),
      L = [...drops({ ...q, p }, R, box), [x, y]].slice(-DROPS);
    return { drops: L.length, at: placed(q, L) };
  }
  const placed = (q, L) => q.seed + '|' + L.map(b => b[0].toFixed(3) + ',' + b[1].toFixed(3)).join(' ');
  // a hand on the picture takes the blob that is nearest to where it came down
  function moved(q, p, dx, dy, at, R, box) {
    const h = min(box[2] - box[0], box[3] - box[1]) / 2,
      L = blobs({ ...q, p }, R, box),
      x = (at[0] - (box[0] + box[2]) / 2) / h,
      y = (at[1] - (box[1] + box[3]) / 2) / h,
      far = b => hypot(x - b[0], y - b[1]) - b[2],
      b = L.reduce((a, b) => (far(b) < far(a) ? b : a));
    b[0] = clamp(b[0] + dx / h, (box[0] - box[2]) / 2 / h, (box[2] - box[0]) / 2 / h);
    b[1] = clamp(b[1] + dy / h, (box[1] - box[3]) / 2 / h, (box[3] - box[1]) / 2 / h);
    return { at: placed(q, L) };
  }
  const maskMode = q => q.k === 'photo' && q.p.channel === 'alpha';
  const hasBackdrop = q => !/^(waves|bowl)$/.test(q.k);
  // A normal opaque photograph has no silhouette. Use its lightness in the
  // same fitted frame, keeping the selected backdrop and fade.
  const opaquePhoto = I => I.F[3].every(a => a === 1) && I.F[0].some(l => l !== I.F[0][0]);
  function scene(q, R, box, t, album, n = 340, splash = 1) {
    // everything that can be hidden, as one function of the place
    const p = q.p,
      turn = t * TAU,
      m = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
      unit = 2 / min(box[2] - box[0], box[3] - box[1]),
      back = BACK[p.back],
      wave = p.move == 'waves' ? turn : 0;
    let f;
    if (q.k == 'thing') {
      const own = p.thing == 'file' && album && album.get(q.mesh),
        M = SO.depth(
          p.thing,
          n,
          (p.about * PI) / 180 + (p.move == 'turn' ? turn : 0),
          (p.nod * PI) / 180,
          own && own.mesh && { id: q.mesh, ...own.mesh },
          p.move == 'turn',
        ),
        k = (n * unit) / 2 / p.big;
      f = (x, y) => {
        const u = (x - m[0]) * k + n / 2 - 0.5,
          v = (y - m[1]) * k + n / 2 - 0.5,
          i = floor(u),
          j = floor(v);
        if (i < 0 || j < 0 || i > n - 2 || j > n - 2) return 0;
        const a = M[j * n + i],
          b = M[j * n + i + 1],
          c = M[j * n + n + i],
          d = M[j * n + n + i + 1],
          e = u - i,
          g = v - j;
        // over an edge nothing is mixed, or a thin wall would join the thing to what is behind it
        if (max(a, b, c, d) - min(a, b, c, d) > 0.12) return g < 0.5 ? (e < 0.5 ? a : b) : e < 0.5 ? c : d;
        return (a * (1 - e) + b * e) * (1 - g) + (c * (1 - e) + d * e) * g;
      };
    } else if (q.k == 'photo') {
      const pic = album && album.get(q.img),
        I = pic && pic.read;
      if (I && I.tone) {
        const alpha = maskMode(q),
          opacity = alpha && !opaquePhoto(I),
          r = max(alpha ? 0 : 1, round((p.soft * max(I.w, I.h)) / 90)),
          key = (opacity ? 'alpha' : 'light') + r;
        I.soft = I.soft || {};
        const S = (I.soft[key] = I.soft[key] || softened(I, r, opacity)),
          // Two box passes reach 2r beyond a fitted photo. Ease that edge
          // into the scene, keeping real alpha masks and hard edges intact.
          rim = alpha && !opacity ? min(2 * r, min(I.w, I.h) * 0.12) : 0,
          // A silhouette must fit completely, including the transparent rim.
          k = (alpha ? min : max)((box[2] - box[0]) / I.w, (box[3] - box[1]) / I.h) * (alpha ? 0.9 : 1);
        f = (x, y) => {
          const px = I.w / 2 + (x - m[0]) / k,
            py = I.h / 2 + (y - m[1]) / k;
          if (alpha && (px < 0 || py < 0 || px >= I.w || py >= I.h)) return 0;
          const u = clamp(px - (alpha ? 0.5 : 0), 0, I.w - 1),
            v = clamp(py - (alpha ? 0.5 : 0), 0, I.h - 1),
            i = floor(u),
            j = floor(v),
            e = u - i,
            g = v - j,
            right = min(i + 1, I.w - 1),
            below = min(j + 1, I.h - 1) * I.w;
          const height = (
            (S[j * I.w + i] * (1 - e) + S[j * I.w + right] * e) * (1 - g) +
            (S[below + i] * (1 - e) + S[below + right] * e) * g
          );
          if (!rim) return height;
          return height * min(1, min(px, py, I.w - px, I.h - py) / rim);
        };
      } else f = (x, y) => 0.5 + 0.5 * sin((x - m[0]) / 60) * cos((y - m[1]) / 60);
    } else if (q.k == 'blobs') f = melted(q, R, box, p.move == 'float' ? turn : 0);
    else if (q.k == 'waves' && (p.whole || p.drops || p.move == 'run')) f = pond(q, R, box, p.move == 'run' ? 2 * turn : 0, splash, n);
    else f = relief(q.k, R, p);
    let z = f;
    if (!hasBackdrop(q) && p.alpha !== 1) z = (x, y) => (p.alpha ?? 1) * f(x,y);
    if (hasBackdrop(q) && (back || p.alpha !== 1))
      z = (x, y) => {
        const h = f(x, y),
          b = back ? 0.32 * clamp(back((x - m[0]) * unit, (y - m[1]) * unit, wave), 0, 1) : 0,
          top = q.k === 'photo' ? b + (1 - b) * h : !back ? h : h > 0 ? max(b, 0.14 + 0.86 * h) : b;
        return p.alpha === 1 ? top : b + (p.alpha ?? 1) * (top - b);
      };
    const breath = p.move == 'breathe' ? 0.5 - 0.5 * cos(turn) : 1;
    if (p.inv) return (x, y) => 1 - z(x, y) * breath;
    return breath == 1 ? z : (x, y) => z(x, y) * breath;
  }
  function softened(I, r, alpha) {
    // Smooth the chosen channel twice in each direction to tame sharp changes in depth.
    const { w, h } = I;
    let A = new Float32Array(w * h),
      B = new Float32Array(w * h);
    for (let i = 0; i < A.length; i++) {
      const a = I.F[3][i];
      A[i] = alpha ? a : a > 0.3 ? 0.12 + 0.88 * I.tone(I.F[0][i] / a) : 0;
    }
    for (let k = 0; k < 4; k++) {
      const across = k % 2 == 0,
        n = across ? w : h,
        m = across ? h : w,
        at = (i, j) => (across ? j * w + i : i * w + j);
      for (let j = 0; j < m; j++) {
        let s = 0;
        for (let i = -r; i <= r; i++) s += A[at(clamp(i, 0, n - 1), j)];
        for (let i = 0; i < n; i++) {
          B[at(i, j)] = s / (2 * r + 1);
          s += A[at(min(n - 1, i + r + 1), j)] - A[at(max(0, i - r), j)];
        }
      }
      [A, B] = [B, A];
    }
    return A;
  }

  /* ---------- two pictures, one for each eye: through red and cyan glasses, or side by side ---------- */
  // lines are tied to the single picture, so they have no other way to be seen
  const eyes = q => (isLine(q.p.tex) ? 'one' : q.p.see || 'one');
  // where the thing stands in one half of the sheet, and the same thing told for both halves
  function half(q, R, box) {
    const w = (box[2] - box[0]) / 4,
      c = (box[0] + box[2]) / 2,
      one = [c - w, box[1], c + w, box[3]];
    return { one, R: R.page ? { ...R, box: one } : R, both: z => (x, y) => z(x < c ? x + w : x - w, y) };
  }
  function sheetBox(q, R, see, aspect) {
    const b = R.box;
    if (aspect === undefined && see == 'one' && q.p.tex == 'pic' && q.p.layout === 'once') {
      const c = idea.album?.get(q.texture || q.img)?.canvas;
      aspect = c && c.width / c.height;
    }
    if (R.page) return aspect ? fitted(b, aspect) : b;
    // never taller than wide by much, and room for one repeat beside the shape
    const mx = max(70, (b[2] - b[0]) * 0.2),
      my = max(46, (b[3] - b[1]) * 0.12),
      w = max(b[2] - b[0] + 2 * mx, (b[3] - b[1] + 2 * my) * 0.9),
      h = max(b[3] - b[1] + 2 * my, w * 0.5),
      c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
      e = see == 'pair' ? w : w / 2;
    return [c[0] - e, c[1] - h / 2, c[0] + e, c[1] + h / 2];
  }
  function pairRow(z, W, far, deep, out, a, b, near, part) {
    // The left eye sees the texture as it is. The right eye finds every place of it a little shifted, and the nearest one wins.
    const go = d => (far * MU * d) / (2 - MU * d),
      rest = go(deep) / 2, // half of the depth lies behind the paper and half before it
      at = l => l + rest - go(z[l]),
      to = l => round(at(l));
    near.fill(-1);
    part?.fill(0);
    for (let l = 0; l < W; l++) {
      out[a + l] = l;
      const r = to(l),
        end = l < W - 1 && to(l + 1) == r + 2 ? r + 1 : r; // a slope may leave one place open
      for (let x = max(0, r); x <= end && x < W; x++)
        if (z[l] > near[x]) {
          near[x] = z[l];
          out[b + x] = l;
          if (part) part[x] = x - at(l);
        }
    }
    // What only the right eye sees belongs to the farther side. The texture there is folded over.
    for (let x = 0; x < W; x++) {
      if (near[x] >= 0) continue;
      let e = x;
      while (e < W && near[e] < 0) e++;
      const right = e < W && (x == 0 || near[e] < near[x - 1]),
        from = right ? out[b + e] : x ? out[b + x - 1] : 0;
      for (let i = x; i < e; i++) out[b + i] = clamp(right ? from + e - i : from - (i - x + 1), 0, W - 1);
      x = e;
    }
  }
  function glasses(D, N, H) {
    // Red lets the left picture through, cyan the right one. Both eyes must find the same light and dark,
    // so tones are spread out and only the cyan half keeps some colour.
    const W = N / 2,
      out = new Uint8ClampedArray(4 * W * H),
      tone = e => 0.3 * D[e] + 0.59 * D[e + 1] + 0.11 * D[e + 2];
    let lo = 255,
      hi = 0;
    for (let e = 0; e < D.length; e += 28) {
      const v = tone(e);
      lo = min(lo, v);
      hi = max(hi, v);
    }
    const k = hi - lo > 8 ? 215 / (hi - lo) : 1,
      up = hi - lo > 8 ? 20 - lo * k : 0;
    for (let j = 0, o = 0; j < H; j++)
      for (let x = 0; x < W; x++, o += 4) {
        const l = 4 * (j * N + x),
          r = l + 4 * W,
          v = tone(r);
        out[o] = tone(l) * k + up;
        out[o + 1] = v * k + up + 0.45 * (D[r + 1] - v);
        out[o + 2] = v * k + up + 0.45 * (D[r + 2] - v);
        out[o + 3] = 255;
      }
    return out;
  }
  function covering(pic, w, h, ground) {
    // the picture itself, as large as the sheet
    const s = pic.canvas,
      c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true }),
      z = max(w / s.width, h / s.height);
    c.width = w;
    c.height = h;
    x.fillStyle = ground;
    x.fillRect(0, 0, w, h);
    x.drawImage(s, (w - s.width * z) / 2, (h - s.height * z) / 2, s.width * z, s.height * z);
    return { data: x.getImageData(0, 0, w, h).data, height: h };
  }

  /* ---------- one row: which place looks like which ---------- */
  function weaveRow(z, W, eye, out, L, Rr, row, cross, off) {
    // z: depth of every place. out[x]: the place of the texture that is seen here (0 .. far)
    // off: room for what the rounding of a distance left over. With it depth has no steps
    const far = eye / 2, // the repeat of the far wall
      sep = d => ((1 - MU * d) * eye) / (2 - MU * d);
    for (let x = 0; x < W; x++) L[x] = Rr[x] = x;
    for (let x = 0; x < W; x++) {
      const d = cross ? 1 - z[x] : z[x],
        s = round(sep(d)),
        l = x - ((s + (s & row & 1)) >> 1),
        r = l + s;
      if (l < 0 || r >= W) continue;
      // is something nearer in the way of one of the eyes?
      let seen = true;
      if (d < 1)
        for (let t = 1, h = 0; ; t++) {
          h = d + (2 * (2 - MU * d) * t) / (MU * eye);
          if (h >= 1) break;
          const a = x - t < 0 ? 0 : cross ? 1 - z[x - t] : z[x - t],
            c = x + t >= W ? 0 : cross ? 1 - z[x + t] : z[x + t];
          if (a >= h || c >= h) {
            seen = false;
            break;
          }
        }
      if (!seen) continue;
      // the shorter tie is the nearer surface: it wins
      let ok = true;
      if (L[r] != r) {
        if (L[r] < l) {
          Rr[L[r]] = L[r];
          L[r] = r;
        } else ok = false;
      }
      if (Rr[l] != l) {
        if (Rr[l] > r) {
          L[Rr[l]] = Rr[l];
          Rr[l] = l;
        } else ok = false;
      }
      if (ok) {
        L[r] = l;
        Rr[l] = r;
        if (off) off[r] = s - sep(d);
      }
    }
    if (off) return fill(W, floor(far), out, L, Rr, off);
    // colours grow out from the middle, so that a texture is stretched least
    const mid = (W >> 1) - (floor(far) >> 1);
    let last = -10;
    for (let x = mid; x < W; x++) {
      if (L[x] == x || L[x] < mid) {
        out[x] = last == x - 1 ? mod(out[x - 1] + 1, far) : mod(x - mid, far);
        last = x;
      } else out[x] = out[L[x]];
    }
    last = -10;
    for (let x = mid - 1; x >= 0; x--) {
      if (Rr[x] == x) {
        out[x] = last == x + 1 ? mod(out[x + 1] - 1, far) : mod(x - mid, far);
        last = x;
      } else out[x] = out[Rr[x]];
    }
  }
  function fill(W, far, out, L, Rr, off) {
    // The second way to colour a row. Two tied places are a whole number of steps apart, but the depth
    // asked for a little more or less: that little moves the texture, so a round thing has no terraces.
    // out[x] = column + far * n. What comes into view beside something near is new: it is taken from another row (n),
    // or it would match the wall next to it and the eyes would find things that are not there. The other row is after
    // W. A. Steer, Stereograms: technical description. Keeping what rounding left over is our own way to do without his finer grid.
    const mid = (W >> 1) - (far >> 1),
      put = (n, c) => n * far + min(mod(c, far), far - 0.002);
    for (const way of [1, -1]) {
      const T = way > 0 ? L : Rr,
        end = way > 0 ? W : -1,
        has = x => T[x] != x && (way < 0 || T[x] >= mid),
        tied = x => {
          const v = out[T[x]],
            n = floor(v / far);
          return put(n, v - n * far + (way > 0 ? off[x] : -off[T[x]]));
        };
      for (let x = way > 0 ? mid : mid - 1; x != end; ) {
        if (has(x)) {
          out[x] = tied(x);
          x += way;
          continue;
        }
        let e = x;
        while (e != end && !has(e)) e += way;
        const long = abs(e - x),
          a = x == mid ? NaN : out[x - way],
          gap = e == end ? NaN : way * (tied(e) - a);
        if (long < 3 && gap > 0 && gap < long + 2)
          // a surface that leans away: the texture is only stretched
          for (let i = 1; x != e; x += way, i++) out[x] = a + (way * gap * i) / (long + 1);
        else
          for (const g = floor((x - mid) / far); x != e; x += way) out[x] = put(g < 0 ? -2 * g - 1 : 2 * g, x - mid);
      }
    }
  }
  function solve(depth, box, o) {
    // -> { W, H, u: for every place the column of the texture, far, glow, near }
    const k = o.k, // places to a unit
      W = round((box[2] - box[0]) * k),
      H = round((box[3] - box[1]) * k),
      far = max(8, round(o.repeat * k)),
      eye = 2 * far,
      N = o.two ? 2 * W : W, // with two pictures each row holds both, side by side
      u = new (o.fine && !o.two ? Float32Array : Uint16Array)(N * H),
      part = o.fine && o.two ? new Float32Array(N * H) : null, // what rounding left over, for the right eye
      off = o.fine && !o.two ? new Float32Array(W) : null,
      e = max(1, round(far * 0.025)),
      glow = o.light ? new Float32Array(N * H) : null,
      near = o.warm ? new Float32Array(N * H) : null,
      a = o.two && o.cross ? W : 0, // where the picture for the left eye begins
      put = (out, j) => {
        for (let x = 0; x < W; x++) {
          out[j * N + a + x] = T[0][x];
          out[j * N + W - a + x] = T[0][u[j * N + W - a + x]];
        }
      },
      L = new Int32Array(W),
      R = new Int32Array(W),
      T = Array.from({ length: 5 }, () => new Float32Array(W)),
      row = j => {
        const z = new Float32Array(W),
          y = box[1] + (j + 0.5) / k;
        for (let i = 0; i < W; i++) z[i] = clamp(depth(box[0] + (i + 0.5) / k, y) * o.deep, 0, 1);
        return z;
      };
    const kept = new Map(),
      get = j => {
        j = clamp(j, 0, H - 1);
        if (!kept.has(j)) kept.set(j, row(j));
        return kept.get(j);
      };
    for (let j = 0; j < H; j++) {
      if (j % 64 == 0) o.progress?.(j / H);
      const z = glow ? get(j) : row(j);
      if (o.two) pairRow(z, W, far, o.deep, u.subarray(j * N, j * N + N), a, W - a, T[1], part?.subarray(j * N + W - a, j * N + 2 * W - a));
      else weaveRow(z, W, eye, u.subarray(j * W, j * W + W), L, R, j, o.cross, off);
      if (glow) {
        // light from above on the left. Both eyes must see it alike, so it is shared out along every chain of ties
        const up = get(j - e),
          dn = get(j + e),
          s = (0.5 * far) / e / o.deep;
        for (let x = 0; x < W; x++) {
          const dx = clamp((z[min(W - 1, x + e)] - z[max(0, x - e)]) * s * 0.5, -2.5, 2.5),
            dy = clamp((dn[x] - up[x]) * s * 0.5, -2.5, 2.5);
          T[0][x] = 1.3 * ((0.45 * dx + 0.65 * dy + 0.62) / sqrt(1 + dx * dx + dy * dy) - 0.62) + 0.75 * (z[x] - 0.3);
        }
        if (o.two) put(glow, j);
        else share(T, W, L, R, 0.8, glow, j * W);
        kept.delete(j - e - 1);
      }
      if (near) {
        T[0].set(z);
        if (o.two) put(near, j);
        else share(T, W, L, R, 0.6, near, j * W);
      }
    }
    // two pictures need no repeat: the texture is as wide as one of them
    return { W: N, H, u, far: o.two ? W : far, step: far, k, glow, near, part };
  }
  function share([want, a, an, b, bn], W, L, R, hold, out, o) {
    // the smoothest value along each chain: one sweep each way (after weaveRow in KilledByAPixel/stereogram, MIT)
    for (let x = 0; x < W; x++) {
      const l = L[x];
      a[x] = want[x] + (l < x ? hold * a[l] : 0);
      an[x] = 1 + (l < x ? hold * an[l] : 0);
    }
    for (let x = W - 1; x >= 0; x--) {
      const r = R[x];
      b[x] = want[x] + (r > x ? hold * b[r] : 0);
      bn[x] = 1 + (r > x ? hold * bn[r] : 0);
      out[o + x] = (a[x] + b[x] - want[x]) / (an[x] + bn[x] - 1);
    }
  }

  /* ---------- the texture: one strip that is repeated ---------- */
  // An integer number of cells spans the strip. Wrap the seed addresses too,
  // so shapes straddling the join have the same neighbours on both sides.
  const STICKERS = [
    ['kittens', 'Wink cats', 'Two triangles on an oval make ears. Can you find the winking cats?'],
    ['ghosts', 'Boo crew', 'A wave draws the hem of each ghost. Count its little scallops.'],
    ['frogs', 'Jelly frogs', 'Two circles overlap a wide oval. Watch where the eyes land.'],
    ['bots', 'Beep bots', 'Round the corners of a rectangle, then add an antenna. Spot the sleepy robots.'],
  ];
  const TEXTURES = [
    ...STICKERS,
    ['petals', 'Blossoms', 'Four petals grow around each centre. Look for the smaller shapes between them.'],
    ['bends', 'Ribbon turns', 'Each tile joins the midpoints of its edges with two quarter circles. Follow one path.'],
    [
      'glass',
      'Sea glass',
      'Each point takes the colour of its nearest seed. Where two seeds are equally close, a seam appears.',
    ],
    ['prism', 'Facets', 'Four triangles share one tip. Moving the tip changes the facets without changing the square.'],
    ['scales', 'Scales', 'Each row of fans shifts sideways by half a step. Two rows bring the centres back into line.'],
    ['stitch', 'Cross stitch', 'Two diagonal stitches make a cross. Which one looks as if it passes over the other?'],
    ['orbit', 'Eclipses', 'Slide one disc across another to leave a crescent. Look for the direction of the slide.'],
    ['quilt', 'Patchwork', 'A square splits into four smaller squares. Their diagonals turn to form a pinwheel.'],
    ['fire', 'Fire', 'One flame, drawn in rows that overlap like roof tiles. Smooth noise pulls every tip its own way.'],
    ['marble', 'Marble', 'Straight stripes, pushed aside by smooth noise. Push harder and the stripes turn into veins.'],
    ['pebbles', 'Pebbles', 'Each stone is the ground nearest to its own seed. The bands count the steps to the next stone.'],
  ];
  // one sticker about its own middle, a cell wide -> number of a colour, or -1 beside it
  function sticker(kind, x, y, col, row, seed, n) {
    const tilt = (hash(col, row, seed) - 0.5) * 0.5,
      mood = hash(col, row, seed + 1),
      X = x + y * tilt,
      Y = y - x * tilt,
      a = abs(X),
      face = (1 + floor(hash(col, row, seed + 2) * (n - 1))) % n,
      cheek = n > 2 ? 1 + (face % (n - 1)) : 0;
    let inside, eye = -0.02;
    if (kind === 'kittens') {
      inside = X * X + 1.55 * (Y - 0.04) ** 2 < 0.154 ||
        (a < 0.33 && Y < 0 && Y > -0.43 + abs(a - 0.28) * 1.45);
    } else if (kind === 'ghosts') {
      inside = Y < 0 ? X * X + Y * Y < 0.126 : a < 0.355 && Y < 0.29 + 0.057 * cos(26 * X);
    } else if (kind === 'frogs') {
      eye = -0.165;
      inside = X * X + 2.2 * (Y - 0.06) ** 2 < 0.17 || (a - 0.18) ** 2 + (Y - eye) ** 2 < 0.027;
    } else {
      if (Y < -0.25 && (a < 0.021 || a * a + (Y + 0.37) ** 2 < 0.004)) return cheek || face;
      inside = max(0, a - 0.26) ** 2 + max(0, abs(Y - 0.02) - 0.155) ** 2 < 0.0144;
    }
    if (!inside) return -1;
    const wink = mood < 0.33 && X > 0;
    if (((a - 0.17) / (wink ? 0.085 : 0.048)) ** 2 + ((Y - eye) / (wink ? 0.026 : 0.075)) ** 2 < 1) return 0;
    if ((a - 0.245) ** 2 + 3 * (Y - eye - 0.095) ** 2 < 0.005) return cheek;
    if (mood > 0.68) {
      if (a < 0.055 && Y > 0.115 && Y < 0.21) return cheek;
      if (X * X + (Y - 0.105) ** 2 < 0.0065) return 0;
    } else if (a < 0.104 && abs(Y - 0.14 + 4 * a * a) < 0.023) return 0;
    return face;
  }
  function stickerStrip(kind, far, s, seed, n, bare) {
    // Stagger adjacent rows, but wrap cell addresses so the seam stays invisible.
    const cells = max(1, round(far / (s * 8))),
      scale = cells / far;
    return (u, j) => {
      const v = (j + 0.5) * scale,
        row = floor(v),
        t = (u + 0.5) * scale + (row % 2) * 0.5,
        ink = bare ? -1 : sticker(kind, t - floor(t) - 0.5, v - row - 0.5, mod(floor(t), cells), row, seed, n);
      if (ink >= 0) return ink;
      // Confetti fills the quiet gaps with small binocular landmarks.
      const fleck = hash(mod(floor(t * 12), 12 * cells), floor(v * 12), seed + 3);
      return fleck < 0.22 ? floor(fleck * n / 0.22) : 0;
    };
  }
  /* ---------- stickers that are never cut: each stands whole, and only the way to its twin tells the depth ---------- */
  // After an idea by S. Pakin (pictures that are repeated without being bent). z: depths along the middle of the row
  // -> [[x, who, depth]] from left to right, none nearer to the next than `gap`
  function row_(z, W, far, cross, many, gap, shift) {
    const sep = d => ((1 - MU * d) * 2 * far) / (2 - MU * d),
      deep = x => z[clamp(floor(x), 0, W - 1)],
      ask = x => sep(cross ? 1 - deep(x) : deep(x)),
      lo = floor(sep(1)),
      twin = (x, way) => {
        // the place where both eyes meet on the surface; the nearest surface wins. At an edge there may be none
        for (let i = 0; i <= far - lo; i++) {
          const s = cross ? far - i : lo + i;
          if (abs(ask(x + (way * s) / 2) - s) <= 0.75) return x + way * ask(x + (way * s) / 2);
        }
        return NaN;
      },
      mid = (W >> 1) - (far >> 1),
      first = twin(mid, 1) - mid || ask(mid + far / 2),
      start = Array.from({ length: many }, (_, i) => [mid + mod((i + shift) / many, 1) * first, i, 0]).sort((a, b) => a[0] - b[0]),
      all = [];
    for (const way of [1, -1]) {
      const L = way > 0 ? start.slice() : start.slice().reverse(),
        fresh = x => [x, 100 + mod(round((x - mid) / gap), 9999), deep(x)],
        out = x => (way > 0 ? x > W + far : x < -far);
      for (let q = 0; q < 2000; q++) {
        const last = L[L.length - 1];
        if (out(last[0])) break;
        if (q >= L.length) {
          L.push(fresh(last[0] + way * gap * 1.2)); // no twin found a place: begin again
          continue;
        }
        const x = twin(L[q][0], way),
          room = way * (x - last[0]);
        if (!(room > -far)) continue; // seen by one eye only
        const d = deep((x + L[q][0]) / 2);
        if (room < gap) {
          // two want the same place: the nearer one has it, and the other stands behind it
          if (d > last[2] && L.length - 1 > q && L.length > many && way * (x - L[L.length - 2][0]) >= gap) L[L.length - 1] = [x, L[q][1], d];
          continue;
        }
        const n = floor(room / (gap * 1.15)) - 1;
        for (let i = 1; i <= n; i++) L.push(fresh(last[0] + (way * room * i) / (n + 1)));
        L.push([x, L[q][1], d]);
      }
      all.push(...(way > 0 ? L : L.slice(many)));
    }
    return all.sort((a, b) => a[0] - b[0]);
  }
  // A photo and a wall of bricks hold things that are smaller than a sticker: there the old ones follow the surface,
  // or it would be lost (measured in tools/check-stereo-depth.mjs: 76 of 100 places right on bricks, not 94)
  const inOnePiece = q =>
    q.p.whole && q.k != 'photo' && !(hasBackdrop(q) && q.p.back == 'wall') && STICKERS.some(([id]) => id === q.p.tex);
  function whole(D, S, ink, depth, box, o) {
    const { k, H, step: far } = S,
      W = o.two ? S.W / 2 : S.W,
      n = min(5, ink.length),
      many = max(1, round(far / (o.grain * k * 8))),
      cell = far / many,
      least = ((1 - MU * (o.cross ? 1 : o.deep)) * 2) / (2 - MU * (o.cross ? 1 : o.deep)), // the shortest way to a twin
      size = cell * min(1, least / 0.82),
      gap = 0.8 * size,
      rows = max(1, round(H / cell)),
      z = new Float32Array(W),
      go = d => (far * MU * d) / (2 - MU * d),
      stamp = (from, x, y, who, row) => {
        // four looks at every place, so that the outline is smooth
        for (let j = max(0, floor(y - size / 2)); j <= min(H - 1, y + size / 2); j++)
          for (let i = max(0, floor(x - size / 2)); i <= min(W - 1, x + size / 2); i++) {
            const e = 4 * (j * S.W + from + i);
            let r = 0, g = 0, b = 0, m = 0;
            for (let t = 0; t < 4; t++) {
              const c = sticker(o.kind, (i + 0.25 + 0.5 * (t & 1) - x) / size, (j + 0.25 + 0.5 * (t >> 1) - y) / size, who, row, o.seed, n);
              if (c < 0) continue;
              m++;
              r += ink[c][0];
              g += ink[c][1];
              b += ink[c][2];
            }
            if (!m) continue;
            D[e] = (r + (4 - m) * D[e]) / 4;
            D[e + 1] = (g + (4 - m) * D[e + 1]) / 4;
            D[e + 2] = (b + (4 - m) * D[e + 2]) / 4;
          }
      },
      fits = x => x >= 0.46 * size && x <= W - 0.46 * size;
    for (let row = 0; row < rows; row++) {
      const y = ((row + 0.5) * H) / rows,
        shift = (row % 2) / 2 + o.slide * many;
      for (let i = 0; i < W; i++) z[i] = clamp(depth(box[0] + (i + 0.5) / k, box[1] + y / k) * o.deep, 0, 1);
      if (!o.two) {
        for (const [x, who] of row_(z, W, far, o.cross, many, gap, shift)) if (fits(x)) stamp(0, x, y, who, row);
        continue;
      }
      // two pictures: every sticker once in each, the farther ones first
      const all = max(1, round(W / cell)),
        a = o.cross ? W : 0;
      Array.from({ length: all }, (_, i) => {
        const x = mod((i + 0.5 + (row % 2) / 2) / all + o.slide, 1) * W;
        return [x, i, z[min(W - 1, floor(x))]];
      })
        .sort((p, q) => p[2] - q[2])
        .forEach(([x, i, d]) => {
          const to = x + go(o.deep) / 2 - go(d);
          if (!fits(x) || !fits(to)) return;
          stamp(a, x, y, i, row);
          stamp(W - a, to, y, i, row);
        });
    }
  }
  // Smooth noise after K. Perlin, Improving noise, 2002: a slope at every corner, blended. It comes round again after m cells
  const noise = (x, y, m, seed) => {
      const i = floor(x),
        j = floor(y),
        f = x - i,
        g = y - j,
        ease = t => t * t * t * (t * (6 * t - 15) + 10),
        dot = (a, b) => {
          const h = TAU * hash(mod(i + a, m), j + b, seed);
          return cos(h) * (f - a) + sin(h) * (g - b);
        },
        u = ease(f),
        top = dot(0, 0) * (1 - u) + dot(1, 0) * u;
      return top + ease(g) * (dot(0, 1) * (1 - u) + dot(1, 1) * u - top);
    },
    cloud = (x, y, m, seed) => noise(x, y, m, seed) + noise(2 * x, 2 * y, 2 * m, seed + 1) / 2 + noise(4 * x, 4 * y, 4 * m, seed + 2) / 4;
  function natural(kind, far, s, seed, n) {
    // fire, marble and pebbles: lengths in cells, a whole number of them to a repeat
    const m = max(2, round(far / (s * { fire: 6, marble: 6.5, pebbles: 5.5 }[kind]))),
      scale = m / far,
      ink = (h, k = 0) => (1 + ((floor(h * (n - 1)) + k) % max(1, n - 1))) % n;
    if (kind == 'marble')
      return (u, j) => {
        const x = (u + 0.5) * scale,
          y = (j + 0.5) * scale,
          a = 2 * x + 0.7 * y + 2.1 * cloud(x, y, m, seed),
          i = floor(a),
          v = a - i,
          h = hash(mod(i, 2 * m), 7, seed); // every stripe has a colour and a width of its own
        // thin veins run beside the broad ones
        return v < 0.3 + 0.35 * h ? ink(h) : v > 0.72 && v < 0.84 ? ink(h, 1) : v > 0.92 ? ink(h, 2) : 0;
      };
    if (kind == 'pebbles')
      return (u, j) => {
        const x = (u + 0.5) * scale,
          y = (j + 0.5) * scale;
        let first = 9,
          second = 9,
          h = 0;
        for (let b = floor(y) - 1; b <= floor(y) + 1; b++)
          for (let a = floor(x) - 1; a <= floor(x) + 1; a++) {
            const q = mod(a, m),
              d = hypot(x - a - 0.15 - 0.7 * hash(q, b, seed), y - b - 0.15 - 0.7 * hash(q, b, seed + 1));
            if (d < first) {
              second = first;
              first = d;
              h = hash(q, b, seed + 2);
            } else second = min(second, d);
          }
        const e = second - first;
        if (e < 0.1) return 0;
        const band = floor((e - 0.1) / (0.13 + 0.12 * h));
        return ink(h, band % 2 ? 1 + floor(h * 7) % 2 : 0);
      };
    return (u, j) => {
      const x = (u + 0.5) * scale,
        y = (j + 0.5) * scale * 1.5, // rows stand closer than flames
        push = 0.55 * noise(x, y * 0.6, m, seed + 3);
      for (let b = floor(y) + 2; b >= floor(y) - 1; b--) {
        // the row in front hides the one behind
        const t = x + (b % 2 ? 0.5 : 0),
          a = floor(t),
          h = hash(mod(a, m), b, seed),
          up = (b + 0.35 - y) / (1.75 + 0.6 * h); // 0 at the foot, 1 at the tip
        if (up < -0.2 || up > 1) continue;
        const X = abs(t - a - 0.5 + push * up * 1.3 - 0.16 * sin(up * 4 + h * TAU) * up),
          wide = 0.56 * sqrt(max(0, 1 - up)) * (1 - 0.35 * up),
          v = X / max(wide, 1e-6);
        if (v < 1) {
          const heat = v + 0.55 * max(0, up);
          return heat < 0.42 ? ink(h, 2) : heat < 0.82 ? ink(h, 1) : v > 0.88 ? 0 : ink(h);
        }
      }
      return 0;
    };
  }
  function patterned(kind, far, s, seed, n, bare) {
    if (/^(fire|marble|pebbles)$/.test(kind)) return natural(kind, far, s, seed, n);
    if (STICKERS.some(([id]) => id === kind)) return stickerStrip(kind, far, s, seed, n, bare);
    const size = kind === 'glass' ? 2.7 : kind === 'stitch' ? 2.2 : 4.25,
      m = max(3, round(far / (s * size))),
      scale = m / far,
      rand = (a, b, i) => hash(mod(a, m), b, seed + i);
    if (kind === 'glass')
      return (u, j) => {
        const x = (u + 0.5) * scale,
          y = (j + 0.5) * scale;
        let first = Infinity,
          second = Infinity,
          ink = 0;
        for (let b = floor(y) - 1; b <= floor(y) + 1; b++)
          for (let a = floor(x) - 1; a <= floor(x) + 1; a++) {
            const dx = x - a - 0.22 - 0.56 * rand(a, b, 1),
              dy = y - b - 0.22 - 0.56 * rand(a, b, 2),
              d = dx * dx + dy * dy;
            if (d < first) {
              second = first;
              first = d;
              ink = 1 + floor(rand(a, b, 3) * (n - 1));
            } else second = min(second, d);
          }
        return second - first < 0.095 ? 0 : ink % n;
      };
    return (u, j) => {
      const column = floor((u + 0.5) * scale),
        v = (j + 0.5) * scale + (kind === 'stitch' ? (column % 2) * 0.5 : 0),
        b = floor(v),
        t = (u + 0.5) * scale + (kind === 'scales' ? (b % 2) / 2 : 0),
        a = floor(t),
        x = t - a - 0.5,
        y = v - b - 0.5,
        h = rand(a, b, 4),
        g = rand(a, b, 5),
        base = floor(h * n),
        ink = (base + 1 + floor(g * (n - 1))) % n,
        accent = (ink + 1) % n;
      if (kind === 'bends') {
        const Y = g < 0.5 ? -y : y,
          d = abs(min(hypot(x + 0.5, Y + 0.5), hypot(x - 0.5, Y - 0.5)) - 0.5);
        return d < 0.105 ? ink : d < 0.17 ? accent : base;
      }
      if (kind === 'prism') {
        const X = x + 0.5,
          Y = y + 0.5,
          p = 0.22 + 0.56 * h,
          q = 0.22 + 0.56 * g;
        const d = [Y / q, (1 - X) / (1 - p), (1 - Y) / (1 - q), X / p];
        return (base + d.indexOf(min(...d))) % n;
      }
      if (kind === 'scales') {
        const r = mod(y + 0.5 + sqrt(0.36 - x * x), 1);
        return r < 0.12 || (r > 0.3 && r < 0.39) ? ink : r > 0.78 ? accent : base;
      }
      if (kind === 'stitch') {
        // A rigid grid matches again one stitch away, particularly on a
        // gently changing relief. Vary the holes, not the depth constraints.
        const dx = x + (g - 0.5) * 0.22,
          dy = y + (rand(a, b, 6) - 0.5) * 0.22,
          radius = 0.31 + 0.08 * rand(a, b, 7),
          top = 1 + floor(h * (n - 1)),
          over = rand(a, b, 8) < 0.5 ? dx : -dx;
        // Flecks of thread give small matching patches a distinctive mark.
        if (hash(floor(t * 12), floor(v * 12), seed + 9) < 0.14) return accent;
        if (max(abs(dx), abs(dy)) > radius) return 0;
        if (abs(over - dy) < 0.16) return top % n;
        return abs(over + dy) < 0.16 ? (n > 2 ? 1 + (top % (n - 1)) : top % n) : 0;
      }
      if (kind === 'quilt') {
        const X = abs(x),
          Y = abs(y);
        const flip = x * y < 0 !== g < 0.5;
        return (flip ? X : Y) > (flip ? Y : X) ? base : x * y < 0 ? ink : accent;
      }
      const r = hypot(x, y);
      if (kind === 'orbit') {
        if (r > 0.45) return base;
        return hypot(x - 0.22 * cos(TAU * g), y - 0.22 * sin(TAU * g)) < 0.34 ? accent : ink;
      }
      const c = cos((PI * g) / 2),
        d = sin((PI * g) / 2),
        X = abs(x * c - y * d),
        Y = abs(x * d + y * c);
      return r < 0.12 ? accent : hypot(max(X, Y) - 0.26, min(X, Y)) < 0.18 ? ink : base;
    };
  }

  function strip(kind, far, H, k, o) {
    // -> a function (u, j) -> number of a colour; its left side fits its right side
    const n = o.colours,
      s = max(1, round(o.grain * k)),
      cols = max(3, round(far / s)),
      cw = far / cols,
      pick = (a, b, t = 0) => floor(hash(a, b, o.seed + t) * n);
    if (TEXTURES.some(([id]) => id === kind)) return patterned(kind, far, o.grain * k, o.seed, n, o.bare);
    if (kind == 'dots')
      return (u, j) => {
        const a = floor(u / cw),
          b = floor(j / cw);
        return pick(a, b);
      };
    if (kind == 'balls') {
      const S = max(4, round(far / max(2, round(far / (s * 3.4))))),
        m = round(far / S);
      return (u, j) => {
        let best = 0,
          top = -1;
        const a = floor(u / S),
          b = floor(j / S);
        for (let y = b - 1; y <= b + 1; y++)
          for (let x = a - 1; x <= a + 1; x++) {
            const q = mod(x, m),
              h = hash(q, y, o.seed),
              cx = (x + 0.2 + 0.6 * h) * S,
              cy = (y + 0.2 + 0.6 * hash(q, y, o.seed + 5)) * S,
              r = S * (0.34 + 0.42 * hash(q, y, o.seed + 9)),
              d = hypot(u + 0.5 - cx, j + 0.5 - cy);
            if (d < r && h > top) {
              top = h;
              const e = floor((d / r) * (1 + floor(hash(q, y, o.seed + 13) * 3)));
              best = (floor(hash(q, y, o.seed + 17) * n) + e) % n;
            }
          }
        return best;
      };
    }
    if (kind == 'grain') {
      const A = Array.from({ length: 6 }, (_, i) => [
        1 + floor(hash(i, 1, o.seed) * 4),
        (hash(i, 2, o.seed) - 0.5) * 0.09,
        hash(i, 3, o.seed) * TAU,
        0.5 + hash(i, 4, o.seed),
      ]);
      return (u, j) => {
        let v = 0;
        for (const [f, g, h, a] of A) v += a * sin((u / far) * TAU * f + (j / k) * g + h);
        return floor(mod(v * (0.9 + 7 / o.grain) + 40, n));
      };
    }
    if (kind == 'tiles') {
      const m = max(2, round(far / (s * 3))),
        S = far / m;
      return (u, j) => {
        const a = floor(u / S),
          b = floor(j / S),
          h = floor(hash(mod(a, m), b, o.seed) * 4),
          x = u / S - a,
          y = j / S - b,
          c = h & 1 ? (h & 2 ? 1 - x : x) : h & 2 ? 1 - y : y,
          d = h & 1 ? y : x,
          i = floor(hash(mod(a, m), b, o.seed + 3) * n);
        return hypot(c, d - 0.5) < 0.42 ? (i + 1 + floor(hash(mod(a, m), b, o.seed + 7) * (n - 1))) % n : i;
      };
    }
    return () => 0;
  }

  const LINES = [
      ['strings', 'Strings'],
      ['weave', 'Woven lines'],
      ['ripples', 'Ripple lines'],
      ['topo', 'Map lines'],
      ['rings', 'Rings'],
      ['net', 'Net'],
      ['note', 'Banknote'],
      ['scribble', 'Scribble'],
    ],
    isLine = t => LINES.some(l => l[0] == t),
    CLOTH = (W_.CLASSIC || []).filter(c => abs(c[3](100)[0][1]) < 1e-6).map(c => [c[0], c[1]]);
  // A word would shrink to dust. Take it apart into letters: what stands
  // over or under another, like a Thai vowel, stays with it.
  function pieces(rings) {
    const all = [];
    for (const [a, b, P] of rings.map(P => { const b = G.boxOf([P]); return [b[0], b[2], P]; }).sort((x, y) => x[0] - y[0])) {
      const last = all[all.length - 1];
      if (last && a < last.end - 0.3 * min(b - a, last.end - last.start)) {
        last.L.push(P);
        last.end = max(last.end, b);
      } else all.push({ start: a, end: b, L: [P] });
    }
    return all.map(p => p.L);
  }
  function sheetStrip(q, R, far, H, k, pal, seed) {
    // a strip as wide as one repeat, drawn on a canvas; whatever leaves on one side comes in on the other
    const p = q.p,
      c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true }),
      n = min(5, pal.length - 1),
      ink = v => pal[1 + (floor(v * n) % n)];
    c.width = far;
    c.height = H;
    x.fillStyle = pal[0];
    x.fillRect(0, 0, far, H);
    if (p.tex == 'cloth') {
      const C = W_.CLASSIC.find(c => c[0] == p.cloth) || W_.CLASSIC[0],
        // two pictures of an even cloth fit again one step away, so there the steps are longer than the shifts
        m = max(1, round(far / (p.grain * k * (eyes(q) == 'one' ? 15 : 32)))),
        s0 = 100,
        z = far / m / C[3](s0)[0][0],
        [a, b] = C[3](s0),
        I = C[4](s0, 0.45);
      for (let j = floor(-1 - H / (abs(b[1]) * z)); j <= ceil(1 + H / (abs(b[1]) * z)); j++)
        for (let i = -1; i <= m + 1; i++) {
          const u = i * a[0] + mod(j * b[0], a[0]),
            v = j * b[1];
          x.setTransform(z, 0, 0, z, u * z, v * z);
          for (const t of I) {
            x.beginPath();
            for (const L of t.P || [t.L]) {
              L.forEach((w, i) => (i ? x.lineTo(w[0], w[1]) : x.moveTo(w[0], w[1])));
              if (t.P || t.closed) x.closePath();
            }
            x.fillStyle = x.strokeStyle = pal[(t.c || 0) % pal.length];
            x.lineWidth = t.w || 1;
            x.lineCap = x.lineJoin = 'round';
            if (t.P) x.fill('evenodd');
            else x.stroke();
          }
        }
    } else {
      // little figures or letters, thrown down until the ground is covered
      let S = null;
      if (p.tex == 'mini') {
        const F = FG.find(f => f.id == p.mini);
        let L;
        if (F) L = [Array.from({ length: F.P.length / 2 }, (_, i) => [F.P[2 * i], F.P[2 * i + 1]])];
        else if (!R.page) L = null;
        else L = [Array.from({ length: 24 }, (_, i) => [cos((i / 24) * TAU), sin((i / 24) * TAU)])];
        S = (L ? [L] : pieces(R.rings)).map(L => {
          const b = G.boxOf(L),
            e = 1 / max(b[2] - b[0], b[3] - b[1]);
          return L.map(P => P.map(w => [(w[0] - (b[0] + b[2]) / 2) * e, (w[1] - (b[1] + b[3]) / 2) * e]));
        });
      }
      const word = letters(p.txt || 'A'),
        s = max(6, p.grain * k * (S ? 5.4 : 4.4)),
        m = max(2, round(far / s)),
        w = far / m,
        rows = ceil(H / w) + 2,
        L = [];
      for (let lay = 0; lay < (S ? 2 : 1); lay++)
        for (let j = -1; j < rows; j++)
          for (let i = 0; i < m; i++) {
            const h = t => hash(i, j, seed + 31 * t + 977 * lay);
            L.push([
              (i + (j % 2 ? 0.5 : 0) + (h(1) - 0.5) * 0.6) * w,
              (j + 0.5 * lay + (h(2) - 0.5) * 0.6) * w,
              h(3),
              h(4),
              h(5),
              h(6),
              i + j * m,
            ]);
          }
      L.sort((a, b) => a[5] - b[5]);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      for (const [u, v, a, b, d, , i] of L)
        for (const o of [-far, 0, far]) {
          if (u + o < -w * 1.4 || u + o > far + w * 1.4) continue;
          const z = w * (S ? 1.25 + 0.5 * b : 1),
            g = (a - 0.5) * (S ? 1.5 : 0.7);
          x.setTransform(z * cos(g), z * sin(g), -z * sin(g), z * cos(g), u + o, v);
          x.fillStyle = ink(d);
          if (S) {
            x.beginPath();
            for (const P of S[mod(i, S.length)]) {
              P.forEach((w, i) => (i ? x.lineTo(w[0], w[1]) : x.moveTo(w[0], w[1])));
              x.closePath();
            }
            x.lineWidth = 0.05;
            x.strokeStyle = pal[0];
            x.fill('evenodd');
            x.stroke();
          } else {
            x.scale(0.026, 0.026);
            x.font = '800 60px "IBM Plex Sans", "Noto Sans Thai", system-ui, sans-serif';
            x.fillText(word[mod(i, word.length)], 0, 0);
          }
        }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    return { data: x.getImageData(0, 0, far, H).data, height: H };
  }

  const idea = {
    id: 'stereo',
    // Sample the actual periodic strip without a hidden shape.
    swatch(kind, colours) {
      if (!['dots', 'balls', 'grain', 'tiles'].includes(kind) && !TEXTURES.some(([id]) => id === kind)) return;
      const canvas = document.createElement('canvas'),
        side = 54;
      canvas.width = canvas.height = side;
      canvas.setAttribute('aria-hidden', 'true');
      const ctx = canvas.getContext('2d'),
        sample = strip(kind, side, side, 1, { colours: min(5, colours.length), grain: 4, seed: 7 });
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          ctx.fillStyle = colours[sample(x, y)];
          ctx.fillRect(x, y, 1, 1);
        }
      return canvas;
    },
    name: 'Hidden in depth',
    born: 'Look through the picture and a shape stands up',
    by: 'Kaleidozoo',
    source: 'Thimbleby, Inglis and Witten, Displaying 3D images, IEEE Computer 27 (10), 1994',
    colours: 'Sorbet',
    first: { t: 'stamp', k: 'heart' },
    dice: true,
    tinted: false,
    fx: false,
    kinds: [
      ['puff', 'Puffed up'],
      ['flat', 'Cut-out'],
      ['steps', 'Terraces'],
      ['waves', 'In a pond'],
      ['bowl', 'Sunk in'],
      ['thing', 'A solid thing'],
      ['photo', 'A picture in relief'],
      ['blobs', 'Soft blobs'],
    ],
    knobs: [
      { k: 'deep', label: 'Depth', a: 0.1, b: 1, step: 0.01, d: 0.7 },
      { k: 'alpha', label: 'Fade into the background', a: 0, b: 1, step: 0.01, d: 1 },
      { k: 'rep', label: 'Repeats across', a: 5, b: 14, step: 1, d: 8, when: q => eyes(q) == 'one' },
      { k: 'grain', label: 'Grain', a: 1.5, b: 12, step: 0.5, d: 3 },
    ],
    extra: {
      steps: [{ k: 'steps', label: 'Steps', a: 2, b: 8, step: 1, d: 4 }],
      waves: [
        { k: 'steps', label: 'Waves', a: 2, b: 8, step: 1, d: 4 },
        { k: 'drops', label: 'Drops', a: 0, b: DROPS, step: 1, d: 0 },
      ],
      thing: [
        { k: 'thing', label: 'Which', list: [...SO.LIST, ['file', 'Your own model']], d: 'duck' },
        { k: 'big', label: 'Size', a: 0.4, b: 1.4, step: 0.01, d: 0.95 },
        { k: 'about', label: 'Turn', a: -180, b: 180, step: 1, d: 0, unit: '°' },
        { k: 'nod', label: 'Nod', a: -90, b: 90, step: 1, d: 0, unit: '°' },
      ],
      blobs: [
        { k: 'many', label: 'Blobs', a: 1, b: 12, step: 1, d: 6 },
        { k: 'big', label: 'Size', a: 0.4, b: 1.4, step: 0.01, d: 1 },
      ],
      photo: [
        {
          k: 'channel',
          label: 'Depth from',
          list: [
            ['light', 'Brightness'],
            ['alpha', 'PNG alpha'],
          ],
          d: 'light',
        },
        { k: 'soft', label: 'Smoother', a: 0, b: 6, step: 0.1, d: 1.5 },
      ],
    },
    more: [
      {
        k: 'back',
        label: 'Behind it',
        d: 'flat',
        list: [
          ['flat', 'Flat'],
          ['rings', 'Ripples'],
          ['waves', 'Waves'],
          ['sea', 'Sea floor'],
          ['bowl', 'Bowl'],
          ['dome', 'Hill'],
          ['slope', 'Slope'],
          ['stairs', 'Stairs'],
          ['wall', 'Bricks'],
          ['dunes', 'Dunes'],
          ['cushions', 'Cushions'],
          ['petals', 'Lotus ripples'],
        ],
        shown: true,
        when: hasBackdrop,
      },
      {
        k: 'tex',
        label: 'Made of',
        d: 'dots',
        list: [
          ['dots', 'Dots'],
          ['balls', 'Balls'],
          ['grain', 'Wood'],
          ['tiles', 'Tiles'],
          ...TEXTURES.map(([id, label]) => [id, label]),
          ['mini', 'Little figures'],
          ['txt', 'Letters'],
          ['cloth', 'Cloth'],
          ...LINES,
          ['pic', 'Your picture'],
        ],
        can: (q, v) => eyes(q) == 'one' || !isLine(v),
        shown: true,
      },
      {
        k: 'mini',
        label: 'Which figures',
        d: 'fish',
        list: [['same', 'The hidden shape'], ...FG.map(f => [f.id, f.name])],
        shown: true,
        when: q => q.p.tex == 'mini',
      },
      {
        k: 'layout',
        label: 'Picture layout',
        d: 'repeat',
        list: [['repeat', 'Repeat'], ['once', 'Single picture']],
        shown: true,
        when: q => q.p.tex === 'pic' && eyes(q) == 'one',
      },
      { k: 'txt', label: 'Letters to use', text: 24, d: 'HELLO', shown: true, when: q => q.p.tex == 'txt' },
      {
        k: 'cloth',
        label: 'Which cloth',
        d: CLOTH.length ? CLOTH[0][0] : '',
        list: CLOTH,
        shown: true,
        when: q => q.p.tex == 'cloth',
      },
      { k: 'light', label: 'Light on it', a: 0, b: 1, step: 0.01, d: 0, shown: true, when: q => !isLine(q.p.tex) },
      {
        k: 'warm',
        label: 'Near is warm, far is cool',
        a: 0,
        b: 1,
        step: 0.01,
        d: 0,
        shown: true,
        when: q => !isLine(q.p.tex) && eyes(q) != 'glasses',
      },
      { k: 'pen', label: 'Pen', a: 0.4, b: 3, step: 0.05, d: 1, shown: true, when: q => isLine(q.p.tex) },
      {
        k: 'move',
        label: 'Press play, or save a video',
        d: 'still',
        list: [
          ['still', 'Still'],
          ['turn', 'It turns'],
          ['breathe', 'It rises and sinks'],
          ['waves', 'Waves run behind'],
          ['drift', 'The pattern drifts'],
          ['float', 'They float'],
          ['run', 'Rings run out'],
        ],
        // no button that would do nothing
        can: (q, v) => v == 'still' || idea.moves({ ...q, p: { ...q.p, move: v } }),
        shown: true,
      },
      { k: 'inv', label: 'Inside out', ck: 1, d: false },
      { k: 'at', label: 'Where the blobs are', text: 220, d: '', shown: true, when: () => false },
      // not controls: which way stickers are laid (and rings go on far from a shape), and a row is coloured.
      // A drawing saved before there were two ways keeps the first
      { k: 'whole', label: 'Stickers in one piece', ck: 1, d: true, was: false, shown: true, when: () => false },
      { k: 'fine', label: 'Depth without steps', ck: 1, d: true, was: false, shown: true, when: () => false },
      {
        k: 'see',
        label: 'Show it as',
        d: 'one',
        list: [
          ['one', 'One picture'],
          ['glasses', '3D glasses'],
          ['pair', 'Side by side'],
        ],
        shown: true,
        when: q => !isLine(q.p.tex),
      },
      { k: 'cross', label: 'For crossed eyes', ck: 1, d: false, shown: true, when: q => eyes(q) != 'glasses' },
      { k: 'help', label: 'Two dots to help the eyes', ck: 1, d: true, shown: true, when: q => eyes(q) != 'glasses' },
    ],
    // The controls under a heading each. A knob that is not named here goes into More.
    sections: q => [
      ['What is hidden', ['thing', 'many', 'big', 'about', 'nod', 'channel', 'soft', 'steps', 'drops']],
      // on a flat background fading does the same as less depth
      ['Near and far', ['deep', 'back', ...(q.p.alpha != 1 || (q.p.back != 'flat' && hasBackdrop(q)) ? ['alpha'] : [])]],
      ['How to look', ['see', 'cross', 'help']],
      ['The pattern on top', ['tex', 'mini', 'layout', 'txt', 'cloth', 'rep', 'grain', 'pen']],
      ['Movement', ['move']],
    ],
    // the bare depths, for the light that shows what is hidden
    relief(q, R, box, t, n, splash) {
      if (eyes(q) != 'pair') return scene(q, R, box, t, idea.album, n, splash);
      const h = half(q, R, box);
      return h.both(scene(q, h.R, h.one, t, idea.album, n, splash));
    },
    grip: q => ({ thing: 'Drag to turn what is hidden.', blobs: 'Drag a blob into another.', waves: 'Tap the water.' })[q.k] || '',
    tap: q => q.k == 'waves', // a tap does what a drag of no length does
    drag(q, p, dx, dy, at, R) {
      if (q.k == 'blobs' || q.k == 'waves') {
        const see = eyes(q),
          box = sheetBox(q, R, see),
          h = see == 'pair' ? half(q, R, box) : { one: box, R },
          c = (box[0] + box[2]) / 2,
          w = (box[2] - box[0]) / 4;
        return (q.k == 'waves' ? dropped : moved)(q, p, dx, dy, see == 'pair' ? [at[0] + (at[0] < c ? w : -w), at[1]] : at, h.R, h.one);
      }
      return {
        about: mod(p.about + dx * 0.4 + 180, 360) - 180,
        nod: clamp(p.nod + dy * 0.4, -90, 90),
      };
    },
    moves: q =>
      q.p.move == 'turn'
        ? q.k == 'thing'
        : q.p.move == 'waves'
          ? /^(rings|waves|sea|dunes|cushions|petals)$/.test(q.p.back) && hasBackdrop(q)
          : q.p.move == 'run'
          ? q.k == 'waves'
          : q.p.move == 'float'
          ? q.k == 'blobs'
          : q.p.move == 'drift'
            ? q.p.tex != 'pic' || eyes(q) == 'one'
            : q.p.move != 'still',
    gen(q, R, look) {
      const p = q.p,
        pic = p.tex == 'pic' && idea.album && idea.album.get(q.texture || q.img),
        // the worker has no picture, only its proportions
        see = eyes(q),
        two = see != 'one',
        aspect = !two && p.tex == 'pic' && p.layout === 'once' && (pic ? pic.canvas.width / pic.canvas.height : look?.aspect),
        box = sheetBox(q, R, see, aspect),
        wide = box[2] - box[0],
        t = (look && look.t) || 0,
        // The worker already sampled the relief and its guide contours.
        // two pictures side by side: the same scene stands in each half
        in2 = see == 'pair' ? half(q, R, box) : { one: box, R, both: z => z },
        first = () => scene(q, in2.R, in2.one, t, idea.album),
        depth = look?.raster || look?.depthMap ? null : first(),
        slide = p.move == 'drift' ? t : 0,
        sheet = {
          box,
          rings: [
            [
              [box[0], box[1]],
              [box[2], box[1]],
              [box[2], box[3]],
              [box[0], box[3]],
            ],
          ],
          page: [wide / 2, (box[3] - box[1]) / 2],
          d: (x, y) => min(x - box[0], box[2] - x, y - box[1], box[3] - y),
        },
        o = {
          progress: look?.progress,
          two,
          repeat: two ? (in2.one[2] - in2.one[0]) / 8 : wide / p.rep,
          deep: p.deep,
          cross: p.cross && see != 'glasses',
          fine: p.fine,
          light: p.light,
          warm: see == 'glasses' ? 0 : p.warm,
          k: ((look && look.fine) || (look && look.quick ? 760 : 1680)) / max(wide, box[3] - box[1]),
        };
      let S = look?.depthMap || null;
      const pixels = pal => {
          S = S || solve(depth || first(), in2.one, o);
          if (look?.solveOnly) return S;
          const { W, H, u, far, k, part } = S,
            D = new Uint8ClampedArray(4 * W * H),
            ink = pal.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
          const canvas_ = !pic && /^(mini|txt|cloth)$/.test(p.tex) && typeof document != 'undefined',
            lift = max(3, round(S.step * 0.31)), // how many rows away the next new piece is taken
            off = pic && two ? 0 : round(slide * far);
          if (pic && p.layout === 'once' && !two) {
            engraved(D, pic, S.u instanceof Uint16Array ? S : { ...S, u: Uint16Array.from(S.u, v => v % far) }, off, p.grain, q.seed);
          } else if (pic || canvas_) {
            const I = pic && two ? covering(pic, far, H, pal[0]) : pic ? strips(pic, far, H, pal, q.seed, k, p.grain) : sheetStrip(q, R, far, H, k, pal, q.seed);
            for (let i = 0, j = 0; j < H; j++)
              for (let x = 0; x < W; x++, i++) {
                const own = pic ? settled(u, i, W) : u[i],
                  v = part ? clamp(own + part[i], 0, far - 1) : own,
                  c = floor(v),
                  m = v - c,
                  at = 4 * mod(j + floor(c / far) * lift, I.height) * far,
                  e = at + 4 * ((c + off) % far),
                  g = m ? at + 4 * ((c + 1 + off) % far) : e;
                D[4 * i] = I.data[e] + m * (I.data[g] - I.data[e]);
                D[4 * i + 1] = I.data[e + 1] + m * (I.data[g + 1] - I.data[e + 1]);
                D[4 * i + 2] = I.data[e + 2] + m * (I.data[g + 2] - I.data[e + 2]);
                D[4 * i + 3] = 255;
              }
          } else {
            // wood has few lines to a repeat, so two pictures keep the repeat
            const apart = inOnePiece(q),
              wide_ = two && p.tex == 'grain' ? S.step : far,
              f = strip(p.tex == 'mini' ? 'balls' : p.tex, wide_, H, k, {
                colours: min(5, ink.length),
                grain: p.grain,
                seed: q.seed,
                bare: apart,
              }),
              rows = [], // the row itself, and those from which new pieces come
              made = [];
            for (let i = 0, j = 0; j < H; j++)
              for (let x = 0; x < W; x++, i++) {
                const w = part ? clamp(u[i] + part[i], 0, far - 1) : u[i],
                  v = floor(w),
                  m = w - v,
                  n = floor(v / far);
                let row = rows[n];
                if (made[n] !== j) {
                  made[n] = j;
                  row = rows[n] = row || new Uint8Array(far);
                  for (let x = 0; x < far; x++) row[x] = f(x % wide_, j + n * lift);
                }
                const c = ink[row[(v + off) % far]],
                  d = m ? ink[row[(v + 1 + off) % far]] : c;
                D[4 * i] = c[0] + m * (d[0] - c[0]);
                D[4 * i + 1] = c[1] + m * (d[1] - c[1]);
                D[4 * i + 2] = c[2] + m * (d[2] - c[2]);
                D[4 * i + 3] = 255;
              }
            if (apart)
              whole(D, S, ink, depth || first(), in2.one, { kind: p.tex, two, slide, cross: o.cross, deep: p.deep, grain: p.grain, seed: q.seed });
          }
          if (S.near)
            for (let i = 0; i < W * H; i++) {
              // near things take on a warm light, far ones a cool one, and keep their brightness
              const v = S.near[i],
                a = 0.75 * p.warm * clamp(v * 1.5, 0, 1),
                b = 0.45 * p.warm * (1 - clamp(v * 2.5, 0, 1)),
                l = 0.3 * D[4 * i] + 0.59 * D[4 * i + 1] + 0.11 * D[4 * i + 2],
                go = (e, n, f) => {
                  const c = D[4 * i + e];
                  D[4 * i + e] = c + (n * l - c) * a + (f * l - c) * b;
                };
              go(0, 1.45, 0.62);
              go(1, 0.92, 0.98);
              go(2, 0.42, 1.55);
            }
          if (S.glow)
            for (let i = 0; i < W * H; i++) {
              const g = Math.exp(1.15 * p.light * S.glow[i]);
              D[4 * i] *= g;
              D[4 * i + 1] *= g;
              D[4 * i + 2] *= g;
            }
          if (see == 'glasses') return { data: glasses(D, W, H), w: W / 2, h: H, S };
          if (see == 'pair') {
            // a gap of plain ground, so that two pictures are seen
            const e = max(1, round(W * 0.006));
            for (let j = 0; j < H; j++)
              for (let x = W / 2 - e; x < W / 2 + e; x++) D.set([...ink[0], 255], 4 * (j * W + x));
          }
          return { data: D, w: W, h: H, S };
        },
        drawn = new Map(),
        sheetOf = pal => {
          const key = pal.join();
          if (drawn.has(key)) return drawn.get(key);
          const I = look?.raster?.key === key ? look.raster : pixels(pal),
            c = document.createElement('canvas');
          c.width = I.w;
          c.height = I.h;
          if (I.bitmap) {
            const target = c.getContext('bitmaprenderer');
            if (target) target.transferFromImageBitmap(I.bitmap);
            else {
              c.getContext('2d').drawImage(I.bitmap, 0, 0);
              I.bitmap.close();
            }
          } else c.getContext('2d').putImageData(new ImageData(I.data, I.w, I.h), 0, 0);
          if (I === look?.raster) look.raster = null; // The canvas now owns this copy.
          drawn.clear();
          drawn.set(key, c);
          return c;
        },
        c0 = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
        rel = [box[0] - c0[0], box[1] - c0[1], box[2] - c0[0], box[3] - c0[1]],
        dotR = max(3.4, wide / 110),
        dots = p.help && see != 'glasses'
          ? [-1, 1].map(s => [see == 'pair' ? (s * wide) / 4 : (s * o.repeat * (p.cross ? (2 * (1 - MU)) / (2 - MU) : 1)) / 2, rel[1] + dotR * 3])
          : [];
      const rest = {
        clip: true,
        R: sheet,
        risen: true,
        room: R.page && !aspect ? null : box,
        rule:
          q.k == 'thing' || q.k == 'photo' || q.k == 'blobs'
            ? look?.contours || hidden(in2.both(depth || first()), box)
            : R.page
              ? []
              : (see == 'pair' ? [-wide / 4, wide / 4] : [0]).flatMap(e =>
                  R.rings.map(L => ({ L: e ? L.map(v => [v[0] + e, v[1]]) : L, closed: true })),
                ),
        ruleName: 'what is hidden',
        facts: [
          [
            'Hidden',
            q.k == 'thing'
              ? idea.extra.thing[0].list.find(l => l[0] == p.thing)[1].toLowerCase()
              : q.k == 'blobs'
                ? p.many + ' soft blobs' + (R.page ? '' : ', melting into your shape or word')
              : q.k == 'photo'
                ? maskMode(q)
                  ? 'opacity sets height, or brightness for opaque photos'
                  : 'your picture: light is near'
                : R.page
                  ? 'a round one. Choose a shape or type a word'
                  : 'your shape or word',
          ],
          [
            'Look',
            see == 'glasses'
              ? 'through red and cyan glasses, red on the left'
              : p.cross
                ? 'in front of the screen'
                : 'far behind the screen',
          ],
        ],
      };
      if (isLine(p.tex)) {
        // only lines: they stay sharp at any size, in SVG too
        const n = look && look.quick ? 300 : 560,
          e = n / max(wide, box[3] - box[1]),
          gw = round(wide * e) + 1,
          gh = round((box[3] - box[1]) * e) + 1,
          Z = new Float32Array(gw * gh),
          sep = d => {
            const z = p.cross ? 1 - d : d;
            return ((2 * (1 - MU * z)) / (2 - MU * z)) * o.repeat * e;
          },
          inks = max(1, look && look.flat ? look.flat.length : 3),
          tidy = v => round(v * 100) / 100;
        for (let j = 0; j < gh; j++)
          for (let i = 0; i < gw; i++) Z[j * gw + i] = clamp(depth(box[0] + i / e, box[1] + j / e) * p.deep, 0, 1);
        const items = PA.lines(p.tex, Z, gw, gh, sep, {
          seed: q.seed,
          dense: clamp(7 / (p.grain + 1), 0.5, 2.4),
          slide,
        }).map(l => ({
          L: l.P.map(v => [tidy(box[0] + v[0] / e), tidy(box[1] + v[1] / e)]),
          c: (l.c % inks) + 1,
          w: round(l.w * p.pen * 1.15 * 20) / 20,
          o: clamp((l.P[0][1] / gh) * 0.9, 0, 1),
        }));
        const disc = (x, y, r, c) => ({
          P: [
            Array.from({ length: 24 }, (_, i) => [
              c0[0] + x + r * cos((i / 24) * TAU),
              c0[1] + y + r * sin((i / 24) * TAU),
            ]),
          ],
          c,
          o: 0,
        });
        return {
          ...rest,
          layers: [
            { items: [...items, ...dots.flatMap(([x, y]) => [disc(x, y, dotR * 1.7, 0), disc(x, y, dotR, 1)])] },
          ],
          facts: [...rest.facts, ['Lines', String(items.length)]],
        };
      }
      return {
        ...rest,
        layers: [
          {
            repeatable: false, // spacing here keeps a single image on the page
            a: [wide * 3, 0],
            b: [0, (box[3] - box[1]) * 3],
            items: [],
            box: rel,
            stamp: {
              exact: true,
              draw(c, pal, source) {
                c.imageSmoothingEnabled = true;
                c.drawImage(source || sheetOf(pal), rel[0], rel[1], wide, box[3] - box[1]);
                for (const [x, y] of dots) {
                  c.fillStyle = '#ffffff';
                  c.beginPath();
                  c.arc(x, y, dotR * 1.55, 0, TAU);
                  c.fill();
                  c.fillStyle = '#111111';
                  c.beginPath();
                  c.arc(x, y, dotR, 0, TAU);
                  c.fill();
                }
              },
              sourceCanvas: sheetOf,
              svg: (id, pal, image) => ({
                defs: `<image id="${id}i" x="${rel[0].toFixed(2)}" y="${rel[1].toFixed(2)}" width="${wide.toFixed(2)}" height="${(box[3] - box[1]).toFixed(2)}" preserveAspectRatio="none" href="${image || sheetOf(pal).toDataURL('image/png')}"/>`,
                body:
                  `<use href="#${id}i"/>` +
                  dots
                    .map(
                      ([x, y]) =>
                        `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(dotR * 1.55).toFixed(2)}" fill="#fff"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${dotR.toFixed(2)}" fill="#111"/>`,
                    )
                    .join(''),
              }),
            },
          },
        ],
        pixels,
      };
    },
    how: q => [
      eyes(q) == 'glasses'
        ? 'Put on red and cyan glasses, with the red glass over your left eye, and look at it as at any picture.'
        : eyes(q) == 'pair' && !q.p.cross
        ? 'Look through the page, as if at something far behind it, until the two pictures slide together into a third in the middle. Keep them small: a phone works well, or a viewer for picture pairs.'
        : q.p.cross
        ? 'Hold a finger half-way to the screen and look at it. Let the picture behind it slide until the two dots become three.'
        : 'Look through the picture, as if at something far behind it. Let the two dots drift until you see three, and wait. A phone held at arm’s length works well.',
      eyes(q) != 'one'
        ? 'Each eye gets a picture of its own. The nearer a place is, the further it is shifted between the two. In dots the shape is in neither picture alone.'
        : q.p.cross
        ? 'When you cross your eyes, a longer repeat brings the surface closer.'
        : 'Each eye sees the same pattern a little shifted. Where the repeat is shorter, the surface seems nearer. The shape is never drawn: only the distances know it.',
      ...(hasBackdrop(q) && q.p.back != 'flat'
        ? ['Fade into the background sinks the hidden shape. At zero, only the background remains.']
        : []),
      ...(q.p.tex === 'pic' && q.p.layout === 'once'
        ? ['The painting appears once. The same engraved lines repeat, closer together where the hidden shape rises.']
        : []),
      ...(q.k == 'blobs'
        ? ['Every blob is a soft hill. Where two hills meet, their heights add up, so a neck grows between them before they touch.']
        : []),
      ...(q.k == 'waves' && q.p.drops ? ['Every drop sends out rings of its own. Where they cross, their heights add up.'] : []),
      ...(inOnePiece(q)
        ? ['No sticker is ever cut. Each stands whole, and only the way to its twin tells how near it is.']
        : []),
      ...TEXTURES.filter(([id]) => id === q.p.tex).map(([, , lesson]) => lesson),
      'Not everyone can see these. Show what is hidden gives it away.',
    ],
    parts: { solve, relief, scene, MU, opaquePhoto, burin, fitted, pieces, eyes, glasses, blobs, strip, row_ },
  };
  const letters = t => {
    // what a reader calls one letter: in Thai a consonant keeps its vowel and its tone mark
    const L =
      typeof Intl != 'undefined' && Intl.Segmenter
        ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(t)].map(s => s.segment)
        : [...t];
    return L.filter(c => c.trim()).length ? L.filter(c => c.trim()) : ['A'];
  };
  function hidden(depth, box) {
    // the edges and some heights of what is hidden, for those who want to be told
    const n = 170,
      k = n / max(box[2] - box[0], box[3] - box[1]),
      w = round((box[2] - box[0]) * k) + 1,
      h = round((box[3] - box[1]) * k) + 1,
      F = new Float32Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) F[j * w + i] = depth(box[0] + i / k, box[1] + j / k) * 5 + 0.5001;
    return PA.contours(F, w, h).map(l => ({ L: l.P.map(v => [box[0] + v[0] / k, box[1] + v[1] / k]) }));
  }
  // the largest sheet of the picture's own proportions
  function fitted(b, aspect) {
    const w = min(b[2] - b[0], (b[3] - b[1]) * aspect) / 2,
      x = (b[0] + b[2]) / 2,
      y = (b[1] + b[3]) / 2;
    return [x - w, y - w / aspect, x + w, y + w / aspect];
  }
  // The lines of one repeat, as an engraver cuts them: long and wandering, no two alike.
  // -> a function (column, row) -> distance to the nearest line, in half gaps: 0 on the line, 1 between two
  function burin(far, pitch, seed) {
    const m = max(4, round(far / pitch)),
      gap = far / m,
      T = Array.from({ length: m }, (_, i) => [0, 1, 2, 3].map(t => hash(i, t, seed) * TAU)),
      row = new Float32Array(m);
    let at = -1;
    return (a, y) => {
      if (y !== at) {
        at = y;
        const v = y / gap;
        for (let i = 0; i < m; i++) {
          const h = T[i];
          row[i] = gap * (i + 0.44 * sin(h[0]) + 0.4 * sin(v * 0.55 + h[1]) + 0.26 * sin(v * 1.3 + h[2]));
        }
      }
      const x = mod(a + SLANT * y, far),
        i = floor(x / gap);
      let l = -Infinity, r = Infinity;
      for (let n = i - 2; n <= i + 3; n++) {
        const c = row[mod(n, m)] + far * floor(n / m);
        if (c <= x) l = max(l, c);
        else r = min(r, c);
      }
      return (2 * min(x - l, r - x)) / (r - l);
    };
  }
  const SLANT = 0.35;
  // Keep the artwork where it is on the page. Only the lines cut into it follow the
  // relief. They are cut deep only where the two eyes meet very different tones.
  function engraved(D, pic, S, offset, grain, seed) {
    const { W, H, k, u, far } = S,
      src = pic.canvas,
      canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d'),
      scale = max(W / src.width, H / src.height),
      w = src.width * scale,
      h = src.height * scale;
    ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
    const art = ctx.getImageData(0, 0, W, H).data,
      line = burin(far, 2.6 * k * grain, seed),
      gap = new Float32Array(far),
      low = new Uint8Array(far),
      high = new Uint8Array(far),
      light = j => (art[j] + 2 * art[j + 1] + art[j + 2]) >> 2;
    for (let y = 0; y < H; y++) {
      for (let a = 0; a < far; a++) gap[a] = line((a + offset) % far, y);
      // One column of the texture can stand for very different tones of the picture.
      low.fill(255);
      high.fill(0);
      const start = y * W;
      for (let i = start; i < start + W; i++) {
        const l = light(4 * i);
        low[u[i]] = min(low[u[i]], l);
        high[u[i]] = max(high[u[i]], l);
      }
      for (let i = start; i < start + W; i++) {
        const a = u[i],
          j = 4 * i,
          l = light(j),
          shade = clamp((gap[a] - 0.45) * 4, -1, 1),
          mid = (high[a] + low[a]) / 2,
          // The two eyes compare places with different tones. What they share stays as it is,
          // and only the difference is held back, the more the larger it is.
          own = l - mid,
          tone = 127.5 + 0.75 * (mid - 127.5 + own / (1 + abs(own) / 16)) + shade * (36 + (42 * (high[a] - low[a])) / 255);
        for (let c = j; c < j + 3; c++) D[c] = tone + 0.75 * (art[c] - l);
        D[j + 3] = 255;
      }
    }
  }
  // Rows are solved one by one, so a single row can jump and leave a fleck in a
  // picture. Take the middle one of five rows, as long as they belong together.
  const five = new Float32Array(5);
  function settled(u, i, W) {
    const a = u[i],
      up = i - 2 * W,
      down = i + 2 * W;
    if (up < 0 || down >= u.length) return a;
    if (u[up] === a && u[down] === a) return a;
    for (let k = 0; k < 5; k++) five[k] = u[up + k * W];
    five.sort();
    return five[2];
  }
  function strips(pic, far, H, pal, seed, k, grain) {
    const s = pic.canvas,
      seam = max(2, round(far * 0.22)),
      z = (far + seam) / s.width,
      high = max(8, s.height * z),
      rows = max(1, round(H / high)),
      // whole copies from top to bottom, as long as that hardly stretches them
      h = abs(H / rows / high - 1) < 0.2 ? ceil(H / rows) : min(H, round(high)),
      c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true });
    c.width = far + seam;
    c.height = h;
    x.fillStyle = pal[0]; // seen through a transparent pattern
    x.fillRect(0, 0, far + seam, h);
    x.drawImage(s, 0, 0, far + seam, h);
    const A = x.getImageData(0, 0, far + seam, h).data,
      D = new Uint8ClampedArray(4 * far * h),
      // Only blend the bottom into the top when another copy follows.
      soft = h < H ? max(1, round(h * 0.08)) : 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < far; i++) {
        const e = 4 * (j * (far + seam) + i),
          f = i < seam ? i / seam : 1,
          g = e + 4 * far * (i < seam ? 1 : 0);
        for (let k = 0; k < 3; k++) D[4 * (j * far + i) + k] = f * A[e + k] + (1 - f) * A[g + k];
      }
    for (let j = 0; j < soft; j++)
      for (let i = 0; i < 4 * far; i++) {
        const f = (j + 1) / (soft + 1),
          b = 4 * far * (h - 1 - (soft - 1 - j)) + i;
        D[b] = D[b] * (1 - f) + D[4 * far * j + i] * f * 0.5 + D[b] * f * 0.5;
      }
    // A sky or a plain logo may have no horizontal detail at all. Engrave
    // fine lines only where a patch is one plain colour, before repeating the strip.
    const cell = max(1, round(k * min(grain, 3) * 0.6)),
      line = burin(far, 2.6 * k * min(grain, 3), seed);
    for (let y = 0; y < h; y++)
      for (let i = 0; i < far; i += 4 * cell) {
        const end = min(far, i + 4 * cell);
        let dark = 255, light = 0;
        for (let x = i; x < end; x++) {
          const o = 4 * (y * far + x),
            l = (D[o] + 2 * D[o + 1] + D[o + 2]) / 4;
          dark = min(dark, l);
          light = max(light, l);
        }
        const strength = 0.22 * max(0, 1 - (light - dark) / 10);
        if (!strength) continue;
        // Put highlights on dark colours and shadows on light ones. Saturated
        // highlights and deep shadows keep their original extreme channels.
        const target = dark + light < 255 ? 255 : 0;
        for (let x = i; x < end; x++) {
          const o = 4 * (y * far + x),
            amount = strength * clamp(2.3 - 4 * line(x, y), 0, 1);
          for (let c = o; c < o + 3; c++) D[c] += amount * (target - D[c]);
        }
      }
    return { data: D, height: h };
  }
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
