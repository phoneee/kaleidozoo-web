/* Solid things, told as distances and looked at along straight rays: how near is the surface at every place?
   Adapted from subjects.js in KilledByAPixel/stereogram, Copyright (c) 2026 Frank Force, MIT licence (see THIRD_PARTY.md).
   Changed here: things can be turned, ball, ring and cube are new, and what comes out is one square map.
   Woven things, knots in space and models from a file are our own: they are not marched but laid down point by point. */
(function (root) {
  'use strict';
  const { sin, cos, abs, max, min, atan2, sqrt, cbrt, PI } = Math;
  const hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z); // Math.hypot is very slow
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const blend = (a, b, k) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - (h * h * k) / 4;
  };
  const ball = (x, y, z, r) => hypot(x, y, z) - r;
  const egg = (x, y, z, a, b, c) => {
    const k = hypot(x / a, y / b, z / c),
      g = hypot(x / (a * a), y / (b * b), z / (c * c));
    return g ? (k * (k - 1)) / g : -min(a, b, c);
  };
  const rod = (x, y, z, ax, ay, az, bx, by, bz, r0, r1) => {
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az;
    const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r0 + (r1 - r0) * t);
  };

  // A swept fin: a flat triangle from the root edge a-b to the tip c, in the plane
  // (u, v), `off` away from it, thinner toward the tip.
  const makeFin = ([au, av], [bu, bv], [cu, cv], thick) => {
    const turn = (bu - au) * (cv - av) - (bv - av) * (cu - au) > 0 ? 1 : -1;
    const edge = (pu, pv, qu, qv) => {
      const k = turn / hypot(qu - pu, qv - pv),
        nu = (qv - pv) * k,
        nv = (pu - qu) * k;
      return [nu, nv, -(pu * nu + pv * nv)];
    };
    const [a0, a1, a2] = edge(au, av, bu, bv),
      [b0, b1, b2] = edge(bu, bv, cu, cv),
      [c0, c1, c2] = edge(cu, cv, au, av);
    const long = 1 / hypot((au + bu) / 2 - cu, (av + bv) / 2 - cv);
    return (u, v, off) => {
      const flat = max(a0 * u + a1 * v + a2, b0 * u + b1 * v + b2, c0 * u + c1 * v + c2);
      const near = max(flat, abs(off) - thick);
      if (near > 0.12) return near - 0.008;
      return max(flat, abs(off) - thick * (1 - 0.7 * clamp(1 - hypot(u - cu, v - cv) * long))) - 0.008;
    };
  };

  // Shark body: [position along it, radius, slope], tail to nose.
  const GIRTH = [
    [-0.95, 0.035, 0],
    [-0.7, 0.055, 0.2],
    [-0.3, 0.19, 0.3],
    [0.12, 0.26, 0],
    [0.6, 0.185, -0.3],
    [0.88, 0.085, -0.45],
    [0.97, 0.02, -1.2],
  ];

  const SHARK_FINS = {
    back: makeFin([0.24, 0.17], [-0.12, 0.17], [-0.17, 0.52], 0.035),
    side: makeFin([0.34, 0.12], [0.04, 0.12], [-0.14, 0.62], 0.03),
    upper: makeFin([-0.72, 0], [-0.93, 0], [-1.02, 0.46], 0.03),
    lower: makeFin([-0.72, 0.02], [-0.93, 0.02], [-1, -0.3], 0.028),
    second: makeFin([-0.48, 0.07], [-0.6, 0.07], [-0.65, 0.19], 0.018),
  };

  // Each: field(x, y, z) with y up and z toward the viewer, fitting in a unit
  // ball. Optional tilt is a rotation [about x, about y, about z], and zoom enlarges
  // it when the picture is wide enough.
  const SUBJECTS = {
    ball: { name: 'Ball', tilt: [0, 0, 0], field: (x, y, z) => ball(x, y, z, 0.85) },
    ring: { name: 'Ring', tilt: [0.7, 0.3, 0], field: (x, y, z) => hypot(hypot(x, y) - 0.62, z) - 0.27 },
    cube: {
      name: 'Cube',
      tilt: [0.5, 0.7, 0],
      field(x, y, z) {
        const a = abs(x) - 0.48,
          b = abs(y) - 0.48,
          c = abs(z) - 0.48;
        return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - 0.05;
      },
    },
    knot: {
      name: 'Knot',
      tilt: [0.25, 0.3, 0],
      field(x, y, z) {
        // A (2,3) knot: two strands winding around a ring. For each, start at the
        // point level with us and slide along the strand to the closest one.
        let best = 9;
        for (let k = 0; k < 2; k++) {
          let a = atan2(y, x) + PI * 2 * k,
            d = 0;
          for (let n = 0; n < 4; n++) {
            const ca = cos(a),
              sa = sin(a),
              r = 0.62 + 0.23 * cos(1.5 * a),
              turn = -0.345 * sin(1.5 * a);
            const dx = x - r * ca,
              dy = y - r * sa,
              dz = z - 0.23 * sin(1.5 * a),
              rise = 0.345 * cos(1.5 * a);
            d = hypot(dx, dy, dz);
            a += clamp(
              (dx * (turn * ca - r * sa) + dy * (turn * sa + r * ca) + dz * rise) / (turn * turn + r * r + rise * rise),
              -0.3,
              0.3,
            );
          }
          best = min(best, d);
        }
        return (best - 0.13) * 0.8;
      },
    },
    planet: {
      name: 'Planet',
      tilt: [0.42, 0, 0.38],
      field(x, y, z) {
        const r = hypot(x, z);
        const ring = max(abs(y) - 0.015, abs(r - 0.82) - 0.17, 0.02 - abs(r - 0.84));
        return min(ball(x, y, z, 0.5), ring) * 0.9;
      },
    },
    heart: {
      name: 'Heart',
      tilt: [0, 0.3, 0],
      field(x, y, z) {
        x *= 1.32;
        y = y * 1.32 + 0.1;
        z *= 1.9;
        return 0.4 * (sqrt(max(0, x * x + y * y + z * z - y * cbrt(x * x + 0.1 * z * z))) - 1);
      },
    },
    duck: {
      name: 'Duck',
      tilt: [0.12, -0.7, 0],
      field(x, y, z) {
        // Faces +z, turned to three-quarter view by the tilt.
        const ax = abs(x);
        let d = egg(x, y + 0.42, z + 0.08, 0.5, 0.4, 0.64); // body
        d = blend(d, rod(x, y, z, 0, -0.28, -0.55, 0, 0.02, -0.8, 0.2, 0.05), 0.2); // tail
        d = blend(d, ball(x, y - 0.32, z - 0.26, 0.36), 0.1); // head
        d = blend(d, egg(ax - 0.47, y + 0.32, z + 0.12, 0.1, 0.22, 0.36), 0.05); // wings
        d = min(d, egg(x, y - 0.26, z - 0.68, 0.17, 0.055, 0.2)); // bill
        return min(d, ball(ax - 0.16, y - 0.43, z - 0.56, 0.055)) * 0.8; // eyes
      },
    },
    gear: {
      name: 'Gears',
      tilt: [-0.45, 0.45, 0],
      field(x, y, z) {
        const gear = (x, y, z, radius, teeth, turn) => {
          const r = hypot(x, y),
            a = atan2(y, x) + turn;
          const edge = radius + 0.055 * clamp(cos(a * teeth) * 2.2, -1, 1);
          const spokes = max(abs(r - radius * 0.56) - radius * 0.2, 0.09 - abs(sin(a * 2.5)) * r);
          return max(r - edge, abs(z) - 0.11, 0.09 - r, -spokes);
        };
        return min(gear(x + 0.32, y + 0.2, z, 0.56, 16, 0), gear(x - 0.53, y - 0.42, z, 0.4, 12, 0.13)) * 0.7;
      },
    },
    tree: {
      name: 'Fir tree',
      tilt: [0.18, 0.3, 0],
      field(x, y, z) {
        const r = hypot(x, z),
          a = atan2(z, x);
        let d = max(r - 0.1, abs(y + 0.8) - 0.14); // trunk
        for (const [base, top, radius, balls] of [
          [-0.7, 0.02, 0.62, 9],
          [-0.3, 0.4, 0.48, 7],
          [0.1, 0.76, 0.34, 5],
        ]) {
          const tall = top - base,
            slope = hypot(tall, radius);
          d = min(d, max(((y - top) * radius + r * tall) / slope, base - y) - 0.015);
          const part = (PI * 2) / balls,
            turn = a - part * Math.round(a / part);
          d = min(d, hypot(r * cos(turn) - radius * 0.93, y - base - 0.03, r * sin(turn)) - 0.075);
        }
        const sy = y - 0.84,
          sr = hypot(x, sy); // star
        const point = abs(((((atan2(x, sy) / (PI * 0.4) + 0.5) % 1) + 1) % 1) - 0.5) * PI * 0.4;
        const star = (sr * cos(point) * 0.42 + sr * sin(point) * 0.94 - 0.17 * 0.42) * 0.9;
        return min(d, max(star, abs(z) - 0.045)) * 0.75;
      },
    },
    snowman: {
      name: 'Snowman',
      tilt: [0.08, -0.45, 0],
      field(x, y, z) {
        const ax = abs(x);
        let d = blend(ball(x, y + 0.52, z, 0.42), ball(x, y - 0.02, z, 0.31), 0.06);
        d = blend(d, ball(x, y - 0.42, z, 0.23), 0.05);
        d = min(d, max(hypot(x, z) - 0.27, abs(y - 0.58) - 0.022)); // hat brim
        d = min(d, max(hypot(x, z) - 0.175, abs(y - 0.74) - 0.17)); // hat
        d = min(d, rod(x, y, z, 0, 0.42, 0.2, 0, 0.4, 0.47, 0.05, 0.008)); // carrot
        d = min(d, ball(ax - 0.085, y - 0.49, z - 0.205, 0.032)); // eyes
        for (const by of [0.13, 0, -0.13]) d = min(d, ball(x, y - by, z - 0.3, 0.036)); // buttons
        d = min(d, rod(ax, y, z, 0.26, 0.08, 0, 0.72, 0.34, 0.06, 0.036, 0.024)); // arms
        d = min(d, rod(ax, y, z, 0.58, 0.26, 0.04, 0.62, 0.42, 0.06, 0.024, 0.018));
        return d * 0.8;
      },
    },
    shark: {
      name: 'Shark',
      tilt: [0.12, -0.92, 0.1],
      zoom: 1.5,
      field(x, y, z) {
        // Faces +z.
        x -= 0.09 * sin(z * 2.6 + 0.4) * clamp(0.7 - z); // body curves as it swims
        const ax = abs(x);
        let k = 1;
        while (k < GIRTH.length - 1 && z > GIRTH[k][0]) k++;
        const [z0, r0, s0] = GIRTH[k - 1],
          [z1, r1, s1] = GIRTH[k],
          step = z1 - z0,
          t = clamp((z - z0) / step);
        const girth = r0 + (r1 - r0) * t * t * (3 - 2 * t) + step * t * (1 - t) * (s0 * (1 - t) - s1 * t);
        let d = (hypot(x / 0.86, y, max(0, abs(z) - 0.95)) - girth) * 0.7;
        const { back, side, upper, lower, second } = SHARK_FINS;
        d = blend(d, back(z, y, x), 0.05);
        d = blend(d, side(z, ax, y + 0.12 + (ax - 0.15) * 0.55), 0.05);
        if (z < -0.3) d = blend(blend(blend(d, upper(z, y, x), 0.04), lower(z, y, x), 0.04), second(z, y, x), 0.03);
        if (z < 0.1) return d * 0.8;
        // Open mouth: cut a wedge under the snout, then add the jaw and teeth.
        const hinge = z - 0.42,
          roof = y + 0.075 + 0.06 * hinge;
        d = max(d, -max(roof, -(y + 0.075 + 0.95 * hinge), -hinge) * 0.8);
        d = blend(d, rod(x * 0.62, y, z, 0, -0.17, 0.36, 0, -0.27, 0.66, 0.085, 0.035), 0.04);
        const a = atan2(x, z - 0.63),
          part = 0.27,
          turn = a - part * Math.round(a / part),
          r = hypot(x, z - 0.63);
        if (abs(a) < 1.7)
          d = min(
            d,
            max(
              hypot(r * cos(turn) - 0.112, r * sin(turn)) - 0.024 * clamp((roof + 0.07) / 0.07),
              abs(roof + 0.025) - 0.045,
            ) * 0.7,
          );
        d = min(d, ball(ax - 0.128, y - 0.045, z - 0.62, 0.03)); // eyes
        for (const gz of [0.22, 0.28, 0.34])
          // gills
          d = max(d, -egg(ax - 0.23, y + 0.02, z - gz, 0.05, 0.1, 0.014));
        return d * 0.75;
      },
    },
    gyroid: {
      name: 'Coral',
      tilt: [0.4, 0.5, 0],
      field(x, y, z) {
        const k = 6.2,
          g = sin(x * k) * cos(y * k) + sin(y * k) * cos(z * k) + sin(z * k) * cos(x * k);
        return max(ball(x, y, z, 0.94), ((abs(g) - 0.55) / k) * 0.6);
      },
    },
  };

  // Find how near the surface is at every pixel, or -9 where there is none. Big sizes
  // start from a half size version and only march again where it has an edge.
  function marchSubject(subject, w, h, about = 0, nod = 0) {
    const { field, zoom = 1 } = subject,
      tilt = [subject.tilt[0] + nod, subject.tilt[1] + about, subject.tilt[2]];
    const out = new Float32Array(w * h),
      size = min(w, h * zoom) * 0.46;
    const [sa, sb, sc] = tilt.map(sin),
      [ca, cb, cc] = tilt.map(cos);
    const view = (x, y, z) => {
      // undo the tilt
      let t = x * cc + y * sc;
      y = y * cc - x * sc;
      x = t;
      t = y * ca + z * sa;
      z = z * ca - y * sa;
      y = t;
      t = x * cb - z * sb;
      z = z * cb + x * sb;
      return field(t, y, z);
    };
    // Step from z toward the back until within `near` of the surface.
    const march = (x, y, z, near) => {
      const reach = 1.1 - x * x - y * y,
        far = reach > 0 ? -sqrt(reach) : z;
      for (let n = 0; n < 90 && z > far; n++) {
        const d = view(x, y, z);
        if (d < near) {
          for (let k = 0; k < 4 && near < 0.01; k++) z -= view(x, y, z); // settle onto it
          return z;
        }
        z -= max(d - near * 0.5, 0.002);
      }
      return -9;
    };
    const marchPixel = (px, py, z) => march((px + 0.5 - w / 2) / size, (h / 2 - py - 0.5) / size, z, 0.0015);

    // One thick ray per block finds empty space and a head start for the rest.
    const BLOCK = 8,
      thick = (BLOCK * 0.75) / size;
    out.fill(-9);
    for (let by = 0; by < h; by += BLOCK)
      for (let bx = 0; bx < w; bx += BLOCK) {
        const cx = (bx + BLOCK / 2 - w / 2) / size,
          cy = (h / 2 - by - BLOCK / 2) / size;
        if (cx * cx + cy * cy > 1.2) continue;
        const start = march(cx, cy, 1.05, thick);
        if (start < -8) continue;
        for (let py = by; py < min(h, by + BLOCK); py++)
          for (let px = bx; px < min(w, bx + BLOCK); px++) out[py * w + px] = marchPixel(px, py, start + thick);
      }
    return out;
  }

  /* ---------- woven things, and a model from a file: every point is laid down, and the nearest one stays ---------- */
  const node = typeof module != 'undefined' && module.exports;
  // name, how the first studio builds it, how thick a cord is, how it is held
  const WOVEN = {
    basket: ['Woven ball', 'weave', { geo: 'ball', ball: '3,5' }, 0.105, [0.35, 0.3, 0]],
    wreath: ['Woven ring', 'weave', { geo: 'torus', a: 12, b: 6 }, 0.052, [0.75, 0.2, 0]],
    urn: ['Woven vase', 'weave', { geo: 'model', model: 'vase' }, 0.036, [0.3, 0.2, 0]],
    coil: ['Knot in space', 'knots', { kind: 'torus', view: 'space', tp: 3, tq: 7 }, 0.085, [0.45, 0, 0]],
    cable: ['Cable', 'knots', { kind: 'cable', view: 'space', bp: 2, bq: 3, cm: 3, ck: 5 }, 0.07, [0.4, 0, 0]],
  };
  const cords = new Map();
  function cordsOf(name) {
    if (cords.has(name)) return cords.get(name);
    const [, tool, d, r] = WOVEN[name],
      I = (node ? require('../studio/instruments.js') : root.Instruments).INS[tool],
      s = I.build(I.clean({ ...I.fresh(), ...d })),
      // over and under stand a whole cord apart. y and z change sides: up is up here
      L = s.strands.map(z =>
        z.pts.map((p, i) => {
          const N = s.ball ? p : z.nrm && z.nrm[i],
            h = N && z.hgt ? z.hgt[i] * r : 0;
          return N ? [p[0] + N[0] * h, -p[1] - N[1] * h, -p[2] - N[2] * h] : [p[0], -p[1], -p[2]];
        }),
      ),
      far = max(...L.flat().map(p => hypot(...p))) + r,
      C = { L: L.map(P => P.map(p => p.map(v => v / far))), closed: s.strands.map(z => z.closed !== false), r: r / far };
    cords.set(name, C);
    return C;
  }
  function onto(n, tilt) {
    // -> from the thing to the map: the way back of `view` in marchSubject
    const [sa, sb, sc] = tilt.map(sin),
      [ca, cb, cc] = tilt.map(cos),
      size = n * 0.46;
    return ([x, y, z]) => {
      const u = x * cb + z * sb,
        w = z * cb - x * sb,
        v = y * ca - w * sa;
      return [n / 2 + (u * cc - v * sc) * size, n / 2 - (v * cc + u * sc) * size, w * ca + y * sa];
    };
  }
  function layCords(C, n, tilt) {
    const out = new Float32Array(n * n).fill(-9),
      put = onto(n, tilt),
      size = n * 0.46,
      R = C.r * size;
    C.L.forEach((P, s) => {
      const Q = P.map(put);
      for (let i = C.closed[s] ? 0 : 1; i < Q.length; i++) {
        const a = Q[(i || Q.length) - 1],
          b = Q[i],
          m = Math.ceil(hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * size)) || 1;
        for (let k = 0; k < m; k++) {
          const t = k / m,
            x = a[0] + (b[0] - a[0]) * t,
            y = a[1] + (b[1] - a[1]) * t,
            z = a[2] + (b[2] - a[2]) * t;
          for (let j = max(0, Math.ceil(y - R - 0.5)); j < n && j + 0.5 <= y + R; j++)
            for (let e = max(0, Math.ceil(x - R - 0.5)); e < n && e + 0.5 <= x + R; e++) {
              const d = R * R - (e + 0.5 - x) ** 2 - (j + 0.5 - y) ** 2;
              if (d < 0) continue;
              const h = z + sqrt(d) / size;
              if (h > out[j * n + e]) out[j * n + e] = h;
            }
        }
      }
    });
    return out;
  }
  function layFaces({ V, F }, n, tilt) {
    const out = new Float32Array(n * n).fill(-9),
      put = onto(n, tilt),
      Q = Array.from({ length: V.length / 3 }, (_, i) => put([V[3 * i], V[3 * i + 1], V[3 * i + 2]]));
    for (let f = 0; f < F.length; f += 3) {
      const [a, b, c] = [Q[F[f]], Q[F[f + 1]], Q[F[f + 2]]],
        all = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (abs(all) < 1e-9) continue; // seen from its edge
      const x1 = max(a[0], b[0], c[0]),
        y1 = max(a[1], b[1], c[1]);
      for (let j = max(0, Math.ceil(min(a[1], b[1], c[1]) - 0.5)); j < n && j + 0.5 <= y1; j++)
        for (let i = max(0, Math.ceil(min(a[0], b[0], c[0]) - 0.5)); i < n && i + 0.5 <= x1; i++) {
          const x = i + 0.5,
            y = j + 0.5,
            v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / all,
            w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / all;
          if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
          const h = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]);
          if (h > out[j * n + i]) out[j * n + i] = h;
        }
    }
    return out;
  }
  const MOST = 12000; // triangles that are kept: more would not be seen in a stereogram
  function obj(text) {
    // the points and faces of a Wavefront OBJ file, as a thing that fits in a unit ball; nothing else in it is used
    const P = [];
    let F = [];
    for (const l of text.split('\n')) {
      const w = l.trim().split(/\s+/);
      if (w[0] == 'v') P.push([+w[1], +w[2], +w[3]]);
      else if (w[0] == 'f') {
        const f = w.slice(1).map(x => {
          const i = parseInt(x);
          return i < 0 ? P.length + i : i - 1;
        });
        for (let i = 2; i < f.length; i++) F.push(f[0], f[i - 1], f[i]);
      }
    }
    if (!F.length || F.some(i => !P[i]) || P.some(p => !p.every(Number.isFinite))) throw Error('no faces');
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const i of F)
      P[i].forEach((v, k) => {
        lo[k] = min(lo[k], v);
        hi[k] = max(hi[k], v);
      });
    const c = lo.map((v, k) => (v + hi[k]) / 2);
    let r = 0;
    for (const i of F) r = max(r, hypot(P[i][0] - c[0], P[i][1] - c[1], P[i][2] - c[2]));
    if (!(r > 0)) throw Error('no size');
    const at = P.map(p => p.map((v, k) => ((v - c[k]) / r) * 0.98));
    // Points that share a small box become one, in larger boxes until few enough faces are left.
    for (let g = 1024; ; g = g > 128 ? g / 2 : g * 0.8) {
      const box = new Map(),
        V = [],
        G = [];
      for (let f = 0; f < F.length; f += 3) {
        const t = [0, 1, 2].map(k => {
          const p = at[F[f + k]],
            key = p.map(v => Math.round(v * g)).join();
          if (!box.has(key)) {
            box.set(key, V.length / 3);
            V.push(...p);
          }
          return box.get(key);
        });
        if (t[0] != t[1] && t[1] != t[2] && t[2] != t[0]) G.push(...t);
        if (G.length > 3 * MOST) break;
      }
      if (G.length > 3 * MOST) continue;
      if (!G.length) throw Error('no faces');
      return { V: Float32Array.from(V), F: Uint16Array.from(G) };
    }
  }
  const HEAD = 'data:model/x-depth;base64,';
  function pack({ V, F }) {
    // short enough to be saved with a drawing: how many points, the points, the faces
    const A = new Uint16Array(1 + V.length + F.length);
    A[0] = V.length / 3;
    V.forEach((v, i) => (A[1 + i] = Math.round((v + 1) * 32767)));
    A.set(F, 1 + V.length);
    const B = new Uint8Array(A.length * 2);
    A.forEach((v, i) => {
      B[2 * i] = v & 255;
      B[2 * i + 1] = v >> 8;
    });
    let s = '';
    for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192));
    return HEAD + btoa(s);
  }
  function unpack(url) {
    const s = atob(url.slice(HEAD.length)),
      A = Uint16Array.from({ length: s.length >> 1 }, (_, i) => s.charCodeAt(2 * i) + 256 * s.charCodeAt(2 * i + 1)),
      n = A[0],
      V = Float32Array.from(A.subarray(1, 1 + 3 * n), v => v / 32767 - 1),
      F = A.slice(1 + 3 * n);
    if (V.length != 3 * n || !F.length || F.length % 3 || F.length > 3 * MOST || F.some(i => i >= n)) throw Error('not a model');
    return { V, F };
  }

  const spans = new Map(),
    maps = new Map();
  // -> a map of n by n places: 0 where there is nothing, 0.25 to 1 from far to near. about and nod turn the thing
  // own: { id, V, F }, the model that is seen when the name is 'file'
  // round: is this one moment of a whole turn?
  function depth(name, n, about = 0, nod = 0, own = null, round = false) {
    if (name == 'file') name = own ? 'file ' + own.id : 'ball';
    const key = [name, n, about.toFixed(3), nod.toFixed(3), round].join();
    if (maps.has(key)) return maps.get(key);
    const s = SUBJECTS[name] || SUBJECTS.ball,
      w = WOVEN[name],
      [x, y, z] = w ? w[4] : [0, 0, 0],
      lay = (n, about) =>
        w
          ? layCords(cordsOf(name), n, [x + nod, y + about, z])
          : name.startsWith('file ')
            ? layFaces(own, n, [nod, about, 0])
            : marchSubject(s, n, n, about, nod),
      span = (out, S) => {
        for (const z of out)
          if (z > -8) {
            if (z < S[0]) S[0] = z;
            if (z > S[1]) S[1] = z;
          }
        return S;
      },
      out = lay(n, about);
    let S = [1, -1];
    if (round) {
      // while it turns, near and far keep their meaning: they come from the whole turn, never from what was drawn before
      const k = name + nod.toFixed(3);
      if (!spans.has(k)) {
        for (let i = 0; i < 16; i++) span(lay(64, (i * PI) / 8), S);
        if (spans.size > 20) spans.clear();
        spans.set(k, S);
      }
      S = [...spans.get(k)];
    }
    span(out, S);
    for (let p = 0; p < out.length; p++)
      out[p] = out[p] < -8 ? 0 : 0.25 + (0.75 * (out[p] - S[0])) / (S[1] - S[0] || 1);
    if (maps.size > 6) maps.delete(maps.keys().next().value);
    maps.set(key, out);
    return out;
  }
  const O = {
    LIST: [...Object.entries(SUBJECTS).map(([k, s]) => [k, s.name]), ...Object.entries(WOVEN).map(([k, w]) => [k, w[0]])],
    depth,
    obj,
    pack,
    unpack,
    HEAD,
  };
  if (node) module.exports = O;
  else root.Solids = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
