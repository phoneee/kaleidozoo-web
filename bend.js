/* What any drawn pattern can go through after its own rule is done: bent, loosened, thinned out, drawn by a shaky hand, coloured by place.
   A setting of 0 changes nothing. bend(items, R, fx, { inks, seed, line }) -> items */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('./region.js') : root.Region;
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, exp, PI } = Math,
    TAU = 2 * PI,
    clamp = G.clamp,
    num = (k, label, a, b, d = 0, step = 0.01) => ({ k, label, a, b, step, d });
  const KNOBS = [
      num('twist', 'Twist', -1, 1),
      num('swell', 'Swell or pinch', -1, 1),
      num('wave', 'Waves', 0, 1),
      num('len', 'Wave length', 0, 1, 0.4),
      num('hand', 'Shaky hand', 0, 1),
      num('loose', 'Loosen', 0, 1),
      num('skip', 'Leave out', 0, 0.9),
      num('fade', 'Shrink outwards', -1, 1),
      num('open', 'Outline only', 0, 1),
    ],
    PLACES = [
      ['own', 'By the rule'],
      ['across', 'Across'],
      ['rings', 'In rings'],
      ['mix', 'By chance'],
    ];
  const start = () => ({ ...Object.fromEntries(KNOBS.map(n => [n.k, n.d])), by: 'own' }),
    idle = f => !f || (KNOBS.every(n => n.k == 'len' || !f[n.k]) && (!f.by || f.by == 'own'));
  function clean(f) {
    if (!f || typeof f != 'object') return null;
    const z = start();
    for (const n of KNOBS) if (Number.isFinite(+f[n.k])) z[n.k] = clamp(+f[n.k], n.a, n.b);
    if (PLACES.some(p => p[0] == f.by)) z.by = f.by;
    return idle(z) ? null : z;
  }
  const rnd = (a, b) => {
    let t = Math.imul((a | 0) ^ Math.imul(b | 0, 0x9e3779b1), 0x2545f491);
    t = Math.imul(t ^ (t >>> 15), 0x1b873593);
    return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
  };
  const cut = (P, s, shut) => {
    const O = [];
    for (let i = 0; i < P.length - (shut ? 0 : 1); i++) {
      const a = P[i],
        b = P[(i + 1) % P.length],
        n = min(60, max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / s)));
      for (let k = 0; k < n; k++) O.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    if (!shut) O.push(P[P.length - 1]);
    return O;
  };
  function bend(items, R, f, o = {}) {
    const b = R.box,
      m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
      far = hypot(b[2] - b[0], b[3] - b[1]) / 2,
      reach = max(b[2] - b[0], b[3] - b[1]) / 2,
      seed = o.seed || 1,
      inks = max(1, o.inks || 3),
      warps = f.twist || f.swell || f.wave,
      long = reach * (0.18 + 1.1 * f.len),
      A = f.wave * long * 0.17,
      go = ([x, y]) => {
        let u = x - m[0],
          v = y - m[1];
        const r = hypot(u, v) / reach;
        if (f.swell) {
          const k = f.swell > 0 ? 1 + 1.1 * f.swell * exp(-3.2 * r * r) : 1 / (1 - 1.1 * f.swell * exp(-3.2 * r * r));
          u *= k;
          v *= k;
        }
        if (f.twist) {
          const g = f.twist * 2.4 * exp(-2.1 * r * r),
            c = cos(g),
            s = sin(g);
          [u, v] = [u * c - v * s, u * s + v * c];
        }
        if (f.wave) {
          const a = A * sin((v / long) * TAU + seed),
            c = A * sin((u / long) * TAU + 1.7 * seed);
          u += a;
          v += c;
        }
        return [m[0] + u, m[1] + v];
      },
      size = clamp(sqrt(((b[2] - b[0]) * (b[3] - b[1])) / max(20, items.length)) * 0.5, 2, 16),
      shake = f.hand * min(5, 0.8 + size * 0.45),
      many = items.reduce((s, i) => s + (i.P ? i.P.reduce((t, P) => t + P.length, 0) : i.L.length), 0),
      fine = many > 120000 ? 24 : many > 40000 ? 12 : 6;
    const tremble = p => {
      // a slow noise, the same for two edges that lie on one another
      const s = 0.055,
        q = (a, b) => sin(p[0] * s * a + p[1] * s * b),
        x = q(1, 2.3) + q(-2.7, 1.1) + 0.6 * q(5.3, 3.9) + 0.4 * q(9.1, -7.7),
        y = q(2.1, -1.3) + q(1.7, 2.9) + 0.6 * q(-4.1, 5.7) + 0.4 * q(7.3, 8.9);
      return [p[0] + x * shake * 0.5, p[1] + y * shake * 0.5];
    };
    const sets = new Map();
    let lone = 0;
    for (const i of items) {
      const k = i.g == null ? 'x' + lone++ : i.g;
      if (!sets.has(k)) sets.set(k, { n: sets.size, L: [] });
      sets.get(k).L.push(i);
    }
    const out = new Map();
    for (const { n, L } of sets.values()) {
      const P0 = L[0].P ? L[0].P[0] : L[0].L;
      let x = 0,
        y = 0;
      for (const p of P0) {
        x += p[0];
        y += p[1];
      }
      x /= P0.length;
      y /= P0.length;
      const lineOnly = L.every(i => i.L && !i.closed),
        id = round(x * 3) * 7919 + round(y * 3) * 131 + (lineOnly ? n : 0),
        r = k => rnd(id + seed * 977, k);
      if (f.skip && r(1) < f.skip) continue;
      const d = hypot(x - m[0], y - m[1]) / far;
      let k = 1,
        g = 0,
        dx = 0,
        dy = 0;
      if (f.fade)
        k *= f.fade > 0 ? 1 - 0.92 * f.fade * clamp(d * 1.15, 0, 1) : 1 + 0.92 * f.fade * clamp(1 - d * 1.15, 0, 1);
      if (f.loose) {
        const q = f.loose * size * 2.2;
        k *= 1 - 0.45 * f.loose * r(2);
        g = (r(3) - 0.5) * f.loose * 1.8;
        dx = (r(4) - 0.5) * q;
        dy = (r(5) - 0.5) * q;
      }
      const moved = k != 1 || g || dx || dy,
        c = cos(g) * k,
        s = sin(g) * k,
        set = ([u, v]) => [x + dx + (u - x) * c - (v - y) * s, y + dy + (u - x) * s + (v - y) * c];
      let tone = null;
      if (f.by && f.by != 'own') {
        const t = f.by == 'across' ? (x - b[0]) / (b[2] - b[0]) : f.by == 'rings' ? d * 2.4 : r(6);
        tone = (floor(clamp(f.by == 'rings' ? t % 1 : t, 0, 0.9999) * inks) % inks) + 1;
      }
      for (const i of L) {
        let q = i;
        const each = F => {
          q = q.P ? { ...q, P: q.P.map(F) } : { ...q, L: F(q.L) };
          delete q.m;
          delete q.l;
        };
        if (warps || shake) each(P => cut(P, fine, !!q.P || !!q.closed));
        if (moved) {
          each(P => P.map(set));
          if (q.w) q.w *= k;
        }
        if (warps) each(P => P.map(go));
        if (shake) each(P => P.map(p => tremble(p)));
        if (tone && q.c > 0) q = { ...q, c: tone };
        if (f.open && q.P) {
          if (q.c > 0) {
            const w = 0.8 + size * 0.22 * f.open;
            q.P.forEach((P, h) => put(out, i, { ...q, P: undefined, L: P, closed: true, w, h }));
          }
          continue;
        }
        put(out, i, q);
      }
    }
    // every figure keeps its old place in the order of painting
    const done = [];
    for (const i of items) if (out.has(i)) done.push(...out.get(i));
    return done;
  }
  const put = (M, i, q) => {
    if (q.P === undefined) delete q.P;
    if (M.has(i)) M.get(i).push(q);
    else M.set(i, [q]);
  };
  const O = { KNOBS, PLACES, start, idle, clean, bend };
  if (node) module.exports = O;
  else root.Bend = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
