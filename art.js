/* Ways of making pictures that belong to a time and not to one person: rules taken from art movements, compositions made here.
   art(kind, R, q) -> { items, tight };  q: { size, w: 0..1, order: 0..1, seed } */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region,
    N = node ? require('./wild.js') : root.Wild,
    K = node ? require('../studio/engine.js') : root.Knot;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI } = Math,
    TAU = 2 * PI,
    clamp = G.clamp;
  const KINDS = [
    ['bulge', 'Swelling squares', 'Op art, 1960s'],
    ['waves', 'Moving stripes', 'Op art, 1960s'],
    ['tilt', 'Turning squares', 'Op art, 1960s'],
    ['planes', 'Lines and planes', 'De Stijl, from 1917'],
    ['blocks', 'Shapes from a school', 'Bauhaus, from 1919'],
    ['rings', 'Rings in squares', 'Early abstract art, 1910s'],
    ['discs', 'Colour discs', 'Orphism, from 1912'],
    ['floats', 'Floating shapes', 'Suprematism, from 1915'],
    ['deco', 'Fans', 'Art deco, 1920s'],
    ['swirl', 'Swirling brush', 'Post-Impressionism, 1880s'],
    ['cut', 'Cut paper', 'Paper cut-outs, 20th century'],
    ['splash', 'Splashes', 'Action painting, about 1950'],
  ];
  // what can be set in each: the name of `w`, the name of `order`, then its own settings [key, label, from, to, step, usual, unit]
  const KNOBS = {
    bulge: [
      'Height',
      'More balls',
      ['big', 'Ball size', 0.4, 1.8, 0.01, 1],
      ['dent', 'Dents', 0, 1, 0.01, 0.5],
      ['soft', 'Round checks', 0, 1, 0.01, 0],
      ['turn', 'Turn', 0, 90, 1, 0, '°'],
    ],
    waves: [
      'Bend',
      'Crowding',
      ['body', 'Thickness', 0.15, 0.85, 0.01, 0.5],
      ['fat', 'Thick and thin', 0, 1, 0.01, 0.5],
      ['inks', 'Colours', 1, 5, 1, 1],
      ['turn', 'Turn', 0, 180, 1, 0, '°'],
    ],
    tilt: [
      'How many inside',
      'Turn each',
      ['sides', 'Corners', 3, 8, 1, 4],
      ['air', 'Air between', 0, 0.6, 0.01, 0],
      ['oneway', 'All turn the same way', false],
    ],
    planes: [
      'Line',
      'Filled',
      ['deep', 'Cuts', 2, 10, 1, 7],
      ['even', 'Even cuts', 0, 1, 0.01, 0],
      ['turn', 'Turn', 0, 90, 1, 0, '°'],
    ],
    blocks: [
      'Painted squares',
      'Fewer shapes',
      ['calm', 'Leave empty', 0, 0.9, 0.01, 0],
      ['same', 'All one way', 0, 1, 0.01, 0],
      [
        'set',
        'Shapes',
        [
          ['all', 'All'],
          ['round', 'Round'],
          ['straight', 'Straight'],
        ],
        'all',
      ],
    ],
    rings: [
      'Rings',
      'Unsteady hand',
      ['square', 'From round to square', 0, 1, 0.01, 0],
      ['off', 'Off the middle', 0, 1, 0.01, 0],
      ['air', 'Air between', 0, 0.5, 0.01, 0],
    ],
    discs: [
      'Rings',
      'Overlap',
      ['big', 'Largest', 0.3, 2, 0.01, 1],
      ['cuts', 'Cuts (0: by chance)', 0, 12, 1, 0],
      ['hole', 'Hole', 0, 0.9, 0.01, 0],
    ],
    floats: [
      'Bulk',
      'How many',
      ['slant', 'Slant', -90, 90, 1, -14, '°'],
      ['stray', 'Disorder', 0, 1, 0.01, 0.05],
      ['rounds', 'Round ones', 0, 1, 0.01, 0.16],
      ['long', 'Length', 0.4, 2.5, 0.01, 1],
    ],
    deco: [
      'Rays',
      'Space between rows',
      ['high', 'Height', 0.5, 1.6, 0.01, 1],
      ['core', 'Heart', 0, 0.75, 0.01, 0.27],
      ['rim', 'Rim', 0, 0.35, 0.01, 0.09],
    ],
    swirl: [
      'Brush',
      'Stars',
      ['big', 'Star size', 0.4, 2.2, 0.01, 1],
      ['pull', 'Pull of the stars', 0, 2.5, 0.01, 1],
      ['long', 'Length of a stroke', 2, 24, 1, 7],
      ['wind', 'Wind', -180, 180, 1, 0, '°'],
    ],
    cut: [
      'Coloured paper',
      'Sharper',
      ['arms', 'Points (0: by chance)', 0, 12, 1, 0],
      ['leaf', 'Leaves', 0, 1, 0.01, 0.48],
      ['big', 'Fill the sheet', 0.5, 1.4, 0.01, 1],
    ],
    splash: [
      'Paint',
      'How many',
      ['long', 'Length', 0.3, 3, 0.01, 1],
      ['curl', 'Curl', 0, 1, 0.01, 0.5],
      ['drops', 'Drops', 0, 0.5, 0.01, 0.05],
      ['blots', 'Blots', 0, 3, 0.01, 1],
    ],
  };
  const box = (x, y, w, h) => [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    disc = (x, y, r, n = clamp(round(8 + r * 0.9), 10, 72)) =>
      Array.from({ length: n }, (_, i) => [x + r * cos((i / n) * TAU), y + r * sin((i / n) * TAU)]),
    wedge = (x, y, r0, r1, a, b) => {
      const n = max(3, ceil(((b - a) * r1) / 5)),
        o = Array.from({ length: n + 1 }, (_, i) => {
          const t = a + ((b - a) * i) / n;
          return [x + r1 * cos(t), y + r1 * sin(t)];
        });
      return r0 < 0.5
        ? [[x, y], ...o]
        : [
            ...o,
            ...Array.from({ length: n + 1 }, (_, i) => {
              const t = b - ((b - a) * i) / n;
              return [x + r0 * cos(t), y + r0 * sin(t)];
            }),
          ];
    },
    turned = (P, a, x, y) => P.map(([u, v]) => [x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a)]);
  function art(kind, R, q) {
    const r = K.rng(q.seed * 101 + 7),
      b = R.box,
      m = N.mids(R),
      f = N.reach(R),
      s = q.size,
      items = [],
      W = b[2] - b[0],
      H = b[3] - b[1],
      o = (x, y) => hypot(x - m[0], y - m[1]) / f,
      near = (x, y, e) => (R.page ? x > b[0] - e && x < b[2] + e && y > b[1] - e && y < b[3] + e : R.d(x, y) > -e),
      pick = L => L[floor(r() * L.length)],
      C = clamp(q.n || 5, 2, 5),
      ink = () => 1 + floor(r() * C),
      own = (k, d) => (q[k] == null ? d : q[k]),
      tilted = ((own('turn', 0) || 0) * PI) / 180,
      about = tilted ? p => turned([[p[0] - m[0], p[1] - m[1]]], tilted, m[0], m[1])[0] : p => p;
    let tight = false;
    if (kind == 'bulge') {
      // a chessboard on a cloth with balls under it
      const B = Array.from({ length: 1 + round(q.order * 4) }, (_, i) =>
          i
            ? [b[0] + W * r(), b[1] + H * r(), f * (0.25 + 0.3 * r()), r() < 1 - own('dent', 0.5) ? 1 : -0.7]
            : [m[0] + (r() - 0.5) * W * 0.2, m[1] + (r() - 0.5) * H * 0.2, f * 0.72, 1],
        ),
        go = (x, y) => {
          let X = x,
            Y = y;
          for (const [u, v, d0, k] of B) {
            const d = d0 * own('big', 1);
            const dx = x - u,
              dy = y - v,
              e = hypot(dx, dy) / d;
            if (e < 1) {
              const z = 1 + k * q.w * 1.5 * (1 - e * e) ** 2;
              X += dx * (z - 1) * 0.62;
              Y += dy * (z - 1) * 0.62;
            }
          }
          return [X, Y];
        },
        n = ceil(f / s) + 1;
      for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
          const x = m[0] + i * s,
            y = m[1] + j * s,
            P = [],
            c = [
              [x, y],
              [x + s, y],
              [x + s, y + s],
              [x, y + s],
            ];
          c.forEach((p, k) => {
            const a = c[(k + 1) % 4];
            for (let t = 0; t < 4; t++) {
              const e = own('soft', 0),
                u = p[0] + ((a[0] - p[0]) * t) / 4 - x - s / 2,
                v = p[1] + ((a[1] - p[1]) * t) / 4 - y - s / 2,
                z = 1 - e + (e * s * 0.5) / hypot(u, v);
              P.push(go(...about([x + s / 2 + u * z, y + s / 2 + v * z])));
            }
          });
          if ((i + j) % 2 == 0) items.push({ P: [P], c: 1, o: o(x, y) });
        }
    } else if (kind == 'waves') {
      // stripes whose bend grows and fades
      const A = f * 0.55 * q.w,
        L = f * (1.3 - 0.8 * q.order),
        ph = r() * 6;
      let k = 0;
      for (let y = m[1] - f - A; y < m[1] + f + A; y += s, k++) {
        const g = (e, z) => {
            const u = (e - m[0]) / L,
              v = (z - m[1]) / f;
            return z + A * sin(u * TAU * 0.5 + ph + 2.4 * v) * (0.35 + 0.65 * cos(v * 1.4) ** 2) * 0.8;
          },
          up = [],
          dn = [];
        for (let i = 0; i <= 90; i++) {
          const x = m[0] - f + (2 * f * i) / 90,
            fat =
              own('body', 0.5) +
              0.64 *
                own('fat', 0.5) *
                min(own('body', 0.5), 1 - own('body', 0.5)) *
                2 *
                sin(((x - m[0]) / L) * PI + (1.7 * (y - m[1])) / f);
          up.push(about([x, g(x, y)]));
          dn.push(about([x, g(x, y + s * fat)]));
        }
        items.push({
          P: [[...up, ...dn.reverse()]],
          c: 1 + (own('inks', 1) > 1 ? k % own('inks', 1) : q.order > 0.75 ? k % 3 : 0),
          o: abs(y - m[1]) / f,
        });
      }
    } else if (kind == 'tilt') {
      const n = max(3, round(4 + 14 * q.w)),
        S = s * 3.2,
        k = ceil(f / S) + 1,
        t = 0.02 + 0.16 * q.order;
      for (let j = -k; j <= k; j++)
        for (let i = -k; i <= k; i++) {
          const x = m[0] + i * S,
            y = m[1] + j * S;
          if (!near(x, y, S * 0.8)) continue;
          let h = (S / 2) * (1 - own('air', 0)),
            g = 0;
          const d = (i + j) % 2 && !own('oneway', false) ? -1 : 1,
            N = own('sides', 4);
          for (let l = 0; l < n && h > 1; l++) {
            items.push({
              P: [
                N == 4
                  ? turned(box(-h, -h, 2 * h, 2 * h), g, x, y)
                  : turned(
                      Array.from({ length: N }, (_, e) => [
                        h * 1.08 * sin((e * TAU) / N),
                        -h * 1.08 * cos((e * TAU) / N),
                      ]),
                      g,
                      x,
                      y,
                    ),
              ],
              c: l % 2 ? 0 : 1 + (floor(l / 2) % 3) * (n > 9 ? 0 : 1),
              o: o(x, y) * 0.7 + (0.3 * l) / n,
            });
            g += d * t;
            h *= cos(PI / N) / cos(PI / N - t);
            if (t < 0.06) h -= (S * 0.32) / n;
          }
        }
    } else if (kind == 'planes') {
      // a page cut by lines that never meet evenly, with few and strong colours
      const w = 2 + q.w * 15,
        go = (x, y, a, c, d) => {
          const wide = a > c,
            l = wide ? a : c;
          if (l < s * 1.3 || d > own('deep', 7) || (d > 2 && r() < 0.12 + 0.2 * q.order)) {
            if (r() < 0.34 + 0.26 * q.order)
              items.push({ P: [box(x, y, a, c)], c: 1 + floor(r() * (C - 1)), o: o(x + a / 2, y + c / 2) });
            return;
          }
          const off = r() < 0.5 ? 0.24 + 0.16 * r() : 0.6 + 0.16 * r(),
            t = l * (off + (0.5 - off) * own('even', 0));
          if (wide) {
            go(x, y, t, c, d + 1);
            go(x + t, y, a - t, c, d + 1);
            L.push([
              [x + t, y],
              [x + t, y + c],
            ]);
          } else {
            go(x, y, a, t, d + 1);
            go(x, y + t, a, c - t, d + 1);
            L.push([
              [x, y + t],
              [x + a, y + t],
            ]);
          }
        },
        L = [];
      if (tilted) go(m[0] - f, m[1] - f, 2 * f, 2 * f, 0);
      else go(b[0], b[1], W, H, 0);
      if (tilted) {
        for (const i of items) i.P = i.P.map(P => P.map(about));
        L.forEach((l, i) => (L[i] = l.map(about)));
      }
      for (const l of L) items.push({ L: l, w: w * (0.75 + 0.5 * r()), c: C, butt: true, o: 0.2 + 0.7 * r() });
    } else if (kind == 'blocks') {
      const n = ceil(f / s) + 1;
      tight = true;
      for (let j = -n; j < n; j++)
        for (let i = -n; i < n; i++) {
          const x = m[0] + i * s,
            y = m[1] + j * s;
          if (!near(x + s / 2, y + s / 2, s)) continue;
          const e = o(x + s / 2, y + s / 2),
            bg = r() < 0.3 + 0.5 * q.w ? ink() : 0;
          let c = ink();
          if (c == bg) c = (c % C) + 1;
          const kit = { round: [0, 1, 2, 4], straight: [3, 5, 6, 3] }[own('set', 'all')],
            t0 = floor(r() * (q.order < 0.5 ? 7 : 4)),
            t = kit ? kit[t0 % (q.order < 0.5 ? 4 : 2)] : t0,
            k0 = floor(r() * 4),
            k = own('same', 0) && r() < own('same', 0) ? 0 : k0,
            cx = x + (k & 1) * s,
            cy = y + (k >> 1) * s,
            a0 = [0, PI / 2, -PI / 2, PI][k];
          if (own('calm', 0) && r() < own('calm', 0)) continue;
          if (bg) items.push({ P: [box(x, y, s, s)], c: bg, o: e });
          if (t == 0) items.push({ P: [wedge(cx, cy, 0, s, a0, a0 + PI / 2)], c, o: e });
          else if (t == 1)
            items.push(
              { P: [wedge(cx, cy, s * 0.5, s, a0, a0 + PI / 2)], c, o: e },
              { P: [wedge(cx, cy, 0, s * 0.22, a0, a0 + PI / 2)], c, o: e },
            );
          else if (t == 2) {
            const h = (k * PI) / 2;
            items.push({ P: [wedge(x + s / 2, y + s / 2, 0, s / 2, h, h + PI)], c, o: e });
          } else if (t == 3)
            items.push({
              P: [
                k % 2
                  ? [
                      [x, y],
                      [x + s, y],
                      [x, y + s],
                    ]
                  : [
                      [x + s, y + s],
                      [x + s, y],
                      [x, y + s],
                    ],
              ],
              c,
              o: e,
            });
          else if (t == 4) items.push({ P: [disc(x + s / 2, y + s / 2, s * 0.36)], c, o: e });
          else if (t == 5)
            for (let l = 0; l < 3; l++)
              items.push({
                P: [k % 2 ? box(x + (s * l) / 3, y, s / 6, s) : box(x, y + (s * l) / 3, s, s / 6)],
                c,
                o: e,
              });
          else items.push({ P: [box(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5)], c, o: e });
        }
    } else if (kind == 'rings') {
      const S = s * 1.5,
        n = ceil(f / S) + 1,
        k = round(3 + 4 * q.w);
      tight = true;
      for (let j = -n; j < n; j++)
        for (let i = -n; i < n; i++) {
          const x = m[0] + i * S,
            y = m[1] + j * S;
          if (!near(x + S / 2, y + S / 2, S)) continue;
          const e = o(x + S / 2, y + S / 2);
          let last = floor(r() * (C + 1));
          const gap = (own('air', 0) * S) / 2;
          items.push({ P: [box(x + gap, y + gap, S - 2 * gap, S - 2 * gap)], c: last, o: e });
          for (let l = 0; l < k; l++) {
            let c;
            do c = floor(r() * (C + 1));
            while (c == last);
            last = c;
            const R1 = S * 0.5 * (1 - own('air', 0)) * (1 - l / k) * (0.97 + 0.06 * r()),
              corner = 2 + 14 * own('square', 0) ** 2,
              slip = own('off', 0) * S * 0.5 * (1 - own('air', 0)) * (l / k) * 0.8,
              wob = q.order * 0.13,
              p = r() * 6,
              z = 3 + floor(r() * 3),
              cx = x + S / 2 + (r() - 0.5) * S * 0.05 * q.order + slip * cos(i * 2.4 + j * 1.7 + q.seed),
              cy = y + S / 2 + (r() - 0.5) * S * 0.05 * q.order + slip * sin(i * 2.4 + j * 1.7 + q.seed);
            items.push({
              P: [
                Array.from({ length: 34 }, (_, i) => {
                  const a = (i / 34) * TAU,
                    d =
                      min(R1 * (1 - wob + wob * sin(z * a + p)), S / 2) /
                      (corner > 2 ? (abs(cos(a)) ** corner + abs(sin(a)) ** corner) ** (1 / corner) : 1);
                  return [cx + d * cos(a), cy + d * sin(a)];
                }),
              ],
              c,
              o: e,
            });
          }
        }
    } else if (kind == 'discs') {
      const D = [];
      const least = R.page ? s * 1.1 : s * 0.3;
      for (let t = 0; t < (R.page ? 700 : 2600); t++) {
        let R0 = max(least, s * 4.6 * own('big', 1) * (1 - t / 500) * (0.5 + 0.5 * r())),
          x = b[0] + W * r(),
          y = b[1] + H * r();
        if (!R.page) {
          const d = R.d(x, y) * 0.96;
          if (d < least) continue;
          R0 = min(d, R0 * 1.6);
          if (own('big', 1) < 1) R0 = max(least, min(R0, s * 4.6 * own('big', 1)));
        }
        if (!near(x, y, R0 * 0.4) || D.some(d => hypot(d[0] - x, d[1] - y) < (d[2] + R0) * (0.99 - 0.35 * q.order)))
          continue;
        D.push([x, y, R0]);
      }
      for (const [x, y, d] of D) {
        const n = max(2, round((2 + 4 * q.w) * sqrt(d / s / 2))),
          by = pick([2, 2, 4]),
          cut = own('cuts', 0) || by,
          deep = 1 - own('hole', 0),
          a0 = r() * PI,
          e = o(x, y);
        for (let l = 0; l < n; l++) {
          const r1 = d * (1 - (deep * l) / n),
            r0 = d * (1 - (deep * (l + 1)) / n),
            j = floor(r() * 5);
          for (let z = 0; z < cut; z++)
            items.push({
              P: [wedge(x, y, r0, r1, a0 + (z * TAU) / cut, a0 + ((z + 1) * TAU) / cut)],
              c: 1 + ((j + z + l) % 5),
              o: e,
            });
        }
      }
    } else if (kind == 'floats') {
      const g = (own('slant', -14) * PI) / 180 + (r() - 0.5) * 0.5,
        n = round(clamp(((W * H) / (s * s)) * 0.4 * (0.3 + q.order), 6, 260));
      for (let i = 0; i < n; i++) {
        const big = (1 - i / n) ** 2,
          x = m[0] + (r() + r() - 1) * W * 0.55,
          y = m[1] + (r() + r() - 1) * H * 0.55,
          l = s * (0.6 + 5.5 * big * r() + 1.6 * r()) * own('long', 1),
          t = r() < own('rounds', 0.16) ? 1 : pick([0, 0, 0, 2, 3]),
          a = g + (r() < 0.22 ? PI / 2 : 0) + (r() - 0.5) * 3.2 * own('stray', 0.05);
        items.push({
          P: [
            t == 1
              ? disc(x, y, l * 0.32)
              : t == 2
                ? turned(
                    [
                      [-l * 0.4, l * 0.3],
                      [l * 0.4, l * 0.3],
                      [0, -l * 0.4],
                    ],
                    a,
                    x,
                    y,
                  )
                : turned(
                    box(-l / 2, -l * (0.04 + 0.3 * q.w * r()), l, l * (0.08 + 0.6 * q.w * r() * (0.4 + big))),
                    a,
                    x,
                    y,
                  ),
          ],
          c: ink(),
          o: i / n,
        });
      }
    } else if (kind == 'deco') {
      const S = s * 1.6,
        n = ceil(f / S) + 1,
        k = round(4 + 6 * q.w),
        tall = own('high', 1),
        rim = own('rim', 0.09),
        core = own('core', 0.27),
        arc = (x, y, ...a) =>
          tall == 1 ? wedge(x, y, ...a) : wedge(x, y, ...a).map(p => [p[0], y + (p[1] - y) * tall]);
      for (let j = -2 * n; j <= 2 * n; j++)
        for (let i = -n; i <= n; i++) {
          const x = m[0] + (i + (j % 2 ? 0.5 : 0)) * S * 2,
            y = m[1] + j * S * 0.5 * tall * (1 + 0.35 * q.order);
          if (!near(x, y - S / 2, S * 1.4 * max(1, tall))) continue;
          const e = 0.5 + (y - m[1]) / f / 2.4;
          items.push(
            { P: [arc(x, y, 0, S, PI, TAU)], c: 0, o: e },
            { P: [arc(x, y, S * (0.97 - rim), S * 0.97, PI, TAU)], c: 1, o: e },
          );
          for (let l = 0; l < k; l++) {
            const a = PI + (PI * (l + 0.16)) / k,
              z = PI + (PI * (l + 0.84)) / k;
            items.push({
              P: [arc(x, y, S * min(core + 0.09, 0.86 - rim), S * (0.89 - rim), a, z)],
              c: 1 + (l % 2 ? 1 : 0),
              o: e,
            });
          }
          items.push({ P: [arc(x, y, 0, S * core, PI, TAU)], c: 3, o: e });
        }
    } else if (kind == 'swirl') {
      // strokes that run round a few stars
      const E = Array.from({ length: 3 + round(5 * q.order) }, () => [
          b[0] + W * r(),
          b[1] + H * r(),
          (r() < 0.5 ? -1 : 1) * (0.6 + r()),
          f * (0.16 + 0.3 * r()) * own('big', 1),
        ]),
        F = (x, y) => {
          const g = (own('wind', 0) * PI) / 180,
            v0 = 0.18 * sin((x / f) * 4 + q.seed);
          let u = 0.7 * cos(g) - v0 * sin(g),
            v = 0.7 * sin(g) + v0 * cos(g);
          for (const [X, Y, k, d] of E) {
            const dx = x - X,
              dy = y - Y,
              e = hypot(dx, dy) || 1,
              z = 2.6 * own('pull', 1) * k * Math.exp(-((e / d) ** 2) * 0.55);
            u -= (z * dy) / e;
            v += (z * dx) / e;
          }
          return atan2(v, u);
        },
        nz = N.noise(q.seed + 3),
        st = s * (0.3 + 0.3 * q.w),
        D = [];
      for (let y = b[1] - s; y < b[3] + s; y += st * 0.82)
        for (let x = b[0] - s; x < b[2] + s; x += st * 1.9) {
          let p = [x + (r() - 0.5) * s, y + (r() - 0.5) * st];
          if (!near(...p, s)) continue;
          const L = [p];
          for (let i = 0; i < own('long', 7); i++) {
            const g = F(...p);
            p = [p[0] + s * 0.3 * cos(g), p[1] + s * 0.3 * sin(g)];
            L.push(p);
          }
          let c = 1 + floor(clamp(nz((x / f) * 2.2 + 5, (y / f) * 3.1 + 5) * 3.6, 0, 2.99));
          const h = E.find(e => hypot(x - e[0], y - e[1]) < e[3] * 0.42);
          if (h)
            c =
              hypot(x - h[0], y - h[1]) < h[3] * 0.16 ? 4 : 1 + (floor((hypot(x - h[0], y - h[1]) / h[3]) * 9) % 2) * 3;
          if (r() < 0.1) c = ink();
          D.push({ L, w: st * 0.74, c, k: r() });
        }
      D.sort((a, z) => a.k - z.k);
      D.forEach((d, i) => (d.o = (i / D.length) * 0.97));
      items.push(...D);
    } else if (kind == 'cut') {
      // leaves and stars as scissors make them, on sheets of paper
      const S = s * 3,
        n = ceil(f / S) + 1;
      tight = false;
      for (let j = -n; j < n; j++)
        for (let i = -n; i < n; i++) {
          const x = m[0] + i * S,
            y = m[1] + j * S;
          if (!near(x + S / 2, y + S / 2, S)) continue;
          const e = o(x + S / 2, y + S / 2),
            bg = i + 2 * j + q.seed + (C < 4 ? floor(j / 2) : 0);
          const g = (((bg % C) + C) % C) + 1,
            paper = r() < 0.35 + 0.65 * q.w,
            c = paper && r() < 0.25 ? 0 : (g % C) + 1;
          if (paper)
            items.push({
              P: [box(x + S * 0.02 * r(), y + S * 0.02 * r(), S * (0.97 + 0.03 * r()), S * (0.97 + 0.03 * r()))],
              c: g,
              o: e,
            });
          const cx = x + S / 2,
            cy = y + S / 2,
            arms0 = 3 + floor(r() * 5),
            arms = own('arms', 0) || arms0,
            wave = r() < own('leaf', 0.48),
            Z = S * own('big', 1),
            a0 = r() * TAU;
          if (wave) {
            const l = Z * 0.43,
              P1 = [],
              P2 = [],
              k = 4 + floor(r() * 3);
            for (let t = 0; t <= 60; t++) {
              const u = t / 60,
                z = Z * 0.06 + Z * 0.27 * abs(sin(u * PI * k)) ** 0.8 * sin(u * PI) ** 0.5,
                bx = -l + 2 * l * u,
                by = Z * 0.08 * sin(u * 4 + a0);
              P1.push([bx - Z * 0.07 * cos(u * PI * k * 2), by - z]);
              P2.push([bx - Z * 0.07 * cos(u * PI * k * 2 + 1), by + z]);
            }
            items.push({ P: [turned([...P1, ...P2.reverse()], a0, cx, cy)], c, o: e });
          } else {
            const P = Array.from({ length: 80 }, (_, t) => {
              const a = (t / 80) * TAU,
                d =
                  Z * (0.13 + 0.3 * (0.5 + 0.5 * cos(arms * a)) ** (1.3 + q.order * 1.5)) * (1 + 0.1 * sin(2 * a + a0));
              return [d * cos(a), d * sin(a)];
            });
            items.push({ P: [turned(P, a0, cx, cy)], c, o: e });
          }
        }
    } else {
      const n = round(clamp(((W * H) / (s * s)) * 0.12 * (0.4 + 1.2 * q.order), 8, 90));
      for (let i = 0; i < n; i++) {
        let x = b[0] + W * r(),
          y = b[1] + H * r(),
          g = r() * TAU,
          v = s * 0.45,
          c = ink(),
          w = s * (0.03 + 0.13 * q.w) * (0.4 + r());
        const L = [],
          steps = round((26 + floor(r() * 60)) * own('long', 1));
        const curl = own('curl', 0.5) * 2;
        let bend = (r() - 0.5) * 0.5 * curl;
        for (let t = 0; t < steps; t++) {
          L.push([x, y]);
          bend = clamp(bend + (r() - 0.5) * 0.28 * curl, -0.55 * curl, 0.55 * curl);
          g += bend;
          const p = v * (0.6 + 0.7 * r());
          x += p * cos(g);
          y += p * sin(g);
          if (r() < own('drops', 0.05))
            items.push({
              P: [disc(x + (r() - 0.5) * s * 0.8, y + (r() - 0.5) * s * 0.8, w * (0.6 + 1.7 * r()))],
              c,
              o: i / n,
            });
        }
        for (let z = 0; z < L.length - 7; z += 7)
          items.push({ L: L.slice(z, z + 8), w: w * (0.5 + 1.1 * r()), c, o: i / n + z / L.length / n });
        if (r() < 0.7 && own('blots', 1) > 0) {
          const X = L[0][0],
            Y = L[0][1],
            d = w * (1.6 + 3 * r()) * own('blots', 1),
            a = r() * 9;
          items.push({
            P: [
              Array.from({ length: 30 }, (_, t) => {
                const u = (t / 30) * TAU,
                  e = d * (1 + 0.22 * sin(3 * u + a) + 0.16 * sin(7 * u + 2 * a));
                return [X + e * cos(u), Y + e * sin(u)];
              }),
            ],
            c,
            o: i / n,
          });
        }
      }
    }
    if (/blocks|rings|discs|deco|cut|tilt/.test(kind)) {
      let n = 0,
        was = null;
      for (const i of items) {
        const k = kind == 'tilt' ? (i.c == 1 && i.P[0].length == 4 && was && i.o < was ? ++n : n) : i.o;
        if (kind == 'tilt') {
          i.g = n;
          was = i.o;
        } else {
          if (k !== was) n++;
          was = k;
          i.g = n;
        }
      }
    }
    return { items, tight };
  }
  const O = { KINDS, KNOBS, art };
  if (node) module.exports = O;
  else root.Art = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
