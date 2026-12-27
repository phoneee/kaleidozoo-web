/* The shapes of a drawing: what each one is filled with, where its copies lie, and how a hand can change it.
   weave() gives every shape its own ground, pattern, size and colour, and returns one picture. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    K = node ? require('./engine.js') : root.Knot,
    F = node ? require('./fills.js') : root.Fills,
    S = node ? require('./surface.js') : root.Surface,
    PR = node ? require('./prints.js') : root.Prints,
    M = node ? require('./motifs.js') : root.Motifs;
  const { min, max, abs, round, hypot, atan2, cos, sin } = Math,
    TAU = 2 * Math.PI,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    num = (v, a, b, d) => {
      const n = v == null || v === '' ? NaN : +v;
      return Number.isFinite(n) ? clamp(n, a, b) : d;
    };

  /* ---------- patterns ---------- */
  const PATS = [
    ['free', 'Organic'],
    ['sq', 'Square'],
    ['dia', 'Diagonal'],
    ['tri', 'Three-way'],
    ['hexa', 'Honeycomb'],
    ['ring', 'Radial'],
    ['basket', 'Basket'],
    ['kagome', 'Kagome'],
    ['star6', 'Six-point stars'],
    ['star8', 'Eight-point stars'],
    ['star12', 'Twelve-point stars'],
    ['rosette', 'Rosettes'],
    ['spiral', 'One spiral'],
    ['maze', 'Maze'],
    ['hyp', 'Hyperbolic'],
    ['motif', 'Motif'],
  ];
  const NET = {
      free: ['free', 0],
      sq: ['sq', 0],
      dia: ['sq', TAU / 8],
      tri: ['tri', 0],
      hexa: ['hex', 0],
      ring: ['ring', 0],
    },
    STAR = {
      basket: ['basket', 45],
      kagome: ['hex', 30],
      star6: ['3636', 60],
      star8: ['488', 67.5],
      star12: ['4612', 67.5],
      rosette: ['31212', 72],
      motif: ['basket', 45],
    },
    ONE = ['spiral', 'maze'],
    PQ = ['4,5', '5,4', '7,3', '3,7', '6,4'];
  const MODE = ['line', 'area', 'hole', 'graph'];
  function clean(o) {
    // a shape from a file or from an older version, with everything it needs; null if nothing is left of it
    if (!o || !Array.isArray(o.pts)) return null;
    const spots = (P, n) =>
        P.slice(0, n)
          .filter(
            p => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]) && p[0] != null && p[1] != null,
          )
          .map(p => [num(p[0], -1e5, 1e5, 0), num(p[1], -1e5, 1e5, 0), ...(p[2] ? [1] : [])]),
      pts = spots(o.pts, 2000),
      mode = MODE.includes(o.mode) ? o.mode : 'line',
      r = mode == 'area' || mode == 'hole' ? num(o.r, 0, 400, 0) && num(o.r, 4, 400, 0) : 0;
    if (pts.length < (r ? 1 : 2)) return null;
    const cuts = (mode == 'area' && Array.isArray(o.cuts) ? o.cuts : [])
      .slice(0, 400)
      .map(k => (k && Array.isArray(k.pts) ? { r: num(k.r, 2, 400, 20), pts: spots(k.pts, 600) } : null))
      .filter(k => k && k.pts.length);
    return {
      kind: String(o.kind || 'pen').slice(0, 8),
      mode,
      n: num(o.n, 1, 10, 4) | 0,
      ...(mode == 'graph'
        ? {
            E: (Array.isArray(o.E) ? o.E : [])
              .slice(0, 6000)
              .map(e => [e[0] | 0, e[1] | 0])
              .filter(([a, b]) => a != b && a >= 0 && b >= 0 && a < pts.length && b < pts.length),
          }
        : {}),
      pat: PATS.some(p => p[0] == o.pat) ? o.pat : 'sq',
      lay: num(o.lay, 1, 4, 1) | 0,
      order: num(o.order, 0, 100, 40),
      pq: PQ.includes(o.pq) ? o.pq : '4,5',
      closed: !!o.closed,
      ...(r ? { r } : {}),
      ...(cuts.length ? { cuts } : {}),
      ...(o.loose && mode == 'line' ? { loose: true } : {}),
      ...(o.top && mode == 'line' ? { top: true } : {}),
      ...(M.valid(o.mot) ? { mot: o.mot } : o.pat == 'motif' ? { mot: 'flake' } : {}),
      ...(o.once ? { once: true } : {}),
      ...(o.hold ? { hold: true } : {}),
      ...(o.solo ? { solo: true } : {}),
      ...(Number.isInteger(o.tone) && o.tone >= 0 ? { tone: o.tone % 1e4 } : {}),
      sym: num(o.sym, 1, 24, 1) | 0,
      mir: !!o.mir,
      cell: num(o.cell, 0, 120, 0) && num(o.cell, 12, 120, 0),
      fit: !!o.fit,
      col: Number.isInteger(o.col) && o.col >= 0 && o.col < 20 ? o.col : PR.valid(o.col) ? o.col : '',
      ang: num(o.ang, 0, 80, 0) && num(o.ang, 25, 80, 0),
      rot: num(o.rot, -90, 90, 0),
      pts,
    }; // cell 0, col '' and ang 0: as the page, or the pattern, has it
  }

  /* ---------- outlines and copies ---------- */
  const shut = o => (o.r ? !!o.closed : o.closed || o.mode != 'line' || (o.n == 1 && !o.loose)),
    ends = o => !!o.r || shut(o); // do its points go round? does its border?
  function hull(P) {
    const Q = P.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
      half = L => {
        const o = [];
        for (const p of L) {
          while (
            o.length > 1 &&
            (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) -
              (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <=
              0
          )
            o.pop();
          o.push(p);
        }
        o.pop();
        return o;
      };
    return [...half(Q), ...half(Q.reverse())];
  }
  const left = new WeakMap(),
    remains = o => {
      const h = left.get(o.cuts);
      if (h && h.pts == o.pts && h.r == o.r) return h.L;
      const L = K.ground([{ ...o, mode: 'area' }], 20)
        .flatMap(r => r.loops.map(l => l.P.slice(0, -1)))
        .sort((a, b) => abs(area(b)) - abs(area(a)));
      left.set(o.cuts, { pts: o.pts, r: o.r, L });
      return L;
    };
  const rims = o =>
    o.mode == 'graph'
      ? [hull(o.pts)]
      : o.mode == 'line'
        ? [K.outline({ ...o, closed: shut(o) })]
        : o.cuts && o.cuts.length
          ? remains(o)
          : K.loops(o); // every border it has: the first is the longest way round, what lies in an odd number of them belongs to it
  const edge = o => rims(o)[0] || [],
    within = (o, p) => {
      let c = false;
      for (const l of rims(o)) if (K.inside(l, p)) c = !c;
      return c;
    },
    whole = o => !o.r && !(o.cuts && o.cuts.length) && K.loops(o).length == 1;
  const drawn = (o, c) =>
    o.mode == 'graph'
      ? o.pts.map(p => ({
          P: Array.from({ length: 9 }, (_, i) => [
            p[0] + c * 0.1 * cos((i * TAU) / 8),
            p[1] + c * 0.1 * sin((i * TAU) / 8),
          ]),
        }))
      : rims(o)
          .filter(P => P[0])
          .map(P => ({ P: ends(o) ? [...P, P[0]] : P, hole: o.mode == 'hole' }));
  const twins = new WeakMap(),
    twin = (pts, key, f) => {
      let m = twins.get(pts);
      if (!m) twins.set(pts, (m = new Map()));
      if (!m.has(key)) m.set(key, pts.map(f));
      return m.get(key);
    }; // the same points turned the same way are the same list, so that what is known about them stays known
  function copies(o, c) {
    // the shape repeated round the centre; a copy that lands on an earlier one is left out
    const out = [o],
      n = o.sym || 1;
    if (n < 2 && !o.mir) return out;
    const L = [edge(o)];
    for (let i = 0; i < n; i++)
      for (const m of o.mir ? [0, 1] : [0]) {
        if (!i && !m) continue;
        const a = (i * TAU) / n,
          x = cos(a),
          s = sin(a),
          f = p => {
            const u = m ? -p[0] : p[0];
            return [u * x - p[1] * s, u * s + p[1] * x, ...(p[2] ? [1] : [])];
          },
          back = p => {
            const u = p[0] * x + p[1] * s;
            return [m ? -u : u, p[1] * x - p[0] * s];
          },
          key = n + '/' + i + '/' + m,
          q = {
            ...o,
            pts: twin(o.pts, key, f),
            ...(o.cuts ? { cuts: twin(o.cuts, key, k => ({ r: k.r, pts: k.pts.map(f) })) } : {}),
            base: o,
            f,
            back,
            flip: !!m,
            el: [i, m],
          },
          P = edge(q),
          st = max(1, P.length >> 4);
        if (
          L.some(z => {
            for (let j = 0; j < P.length; j += st) if (K.distTo(z, P[j], ends(o)) > c * 0.22) return false;
            return true;
          })
        )
          continue;
        out.push(q);
        L.push(P);
      }
    return out;
  }

  const ROOM = { basket: 4, kagome: 4.2, star6: 4.6, star8: 5, star12: 7.4, rosette: 7, spiral: 6, maze: 8 }; // how many cells a pattern wants across a shape before it can be recognised
  const MOST = 3600,
    room = o =>
      o.mode == 'graph'
        ? abs(area(edge(o))) / 2
        : abs(
            K.loops(o).reduce(
              (s, l) => s + abs(area(l)) * (K.loops(o)[0] !== l && K.inside(K.loops(o)[0], l[0]) ? -1 : 1),
              0,
            ),
          ) / 2;
  const span = new WeakMap();
  function threads(o) {
    // how large the squares of a woven picture can be: the whole of it in the middle of the shape, or a good piece of its repeat
    const Q = M.read(o.mot) || M.read('flake'),
      key = o.mot + !!o.once + o.r,
      had = span.get(o.pts);
    if (had && had.key == key && had.cuts == o.cuts) return had.v;
    let v;
    if (o.r) v = (1.94 * o.r) / (Q.net ? 14 : Q.h + 3);
    else if (!o.once) v = Math.sqrt(room(o)) / M.across(o);
    else {
      const P = edge(o),
        b = P.reduce(
          (b, p) => [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])],
          [Infinity, Infinity, -Infinity, -Infinity],
        ),
        m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        e = max(2.4, 0.2 * Q.h),
        fits = k => {
          const x = ((Q.w + e) / 2) * k,
            y = ((Q.h + e) / 2) * k;
          for (let i = 0; i <= 12; i++) {
            const t = i / 6 - 1;
            for (const [u, w] of [
              [t * x, -y],
              [t * x, y],
              [-x, t * y],
              [x, t * y],
            ])
              if (!K.inside(P, [m[0] + u, m[1] + w])) return false;
          }
          return true;
        };
      let a = 0,
        z = max((b[2] - b[0]) / Q.w, (b[3] - b[1]) / Q.h);
      for (let i = 0; i < 22; i++) {
        const k = (a + z) / 2;
        fits(k) ? (a = k) : (z = k);
      }
      v = a || z / 3;
    }
    v /= Math.SQRT1_2;
    span.set(o.pts, { key, cuts: o.cuts, v });
    return v;
  }
  const sizeOf = (D, o) => {
    if (o.mode != 'area') return o.cell || D.cell;
    if (o.pat == 'motif' && !o.cell)
      return max(5, min(60, threads(o)), Math.sqrt((room(o) * (o.sym || 1) * (o.mir ? 2 : 1)) / 9000));
    const A = room(o),
      n = (o.sym || 1) * (o.mir ? 2 : 1);
    return max(
      o.cell ||
        (o.fit && ROOM[o.pat]
          ? min(D.cell, max(12, Math.floor((o.r ? 1.9 * o.r : Math.sqrt(A)) / ROOM[o.pat])))
          : D.cell),
      Math.sqrt((A * n) / MOST),
    );
  }; // its own size, or the page's, or a finer one where there is little room; and never so many cells that the page stands still
  const thin = P => {
    let l = 0;
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length];
      l += hypot(p[0] - q[0], p[1] - q[1]);
    });
    return TAU * K.loops({ pts: P }).reduce((s, L) => s + abs(area(L)), 0) < 0.24 * l * l;
  }; // next to no inside for so long an outline

  /* ---------- fillings that are not nets ---------- */
  const kept = new Map(),
    once = (key, f) => {
      if (kept.has(key)) return kept.get(key);
      const v = f();
      kept.set(key, v);
      if (kept.size > 200) kept.delete(kept.keys().next().value);
      return v;
    };
  const thick = (o, c) => ((o.lay || 1) == 1 ? 0.78 : o.lay / 2 + 0.62) * c,
    fill = (o, c, D, polys, holes, quick) =>
      (o.pat == 'maze'
        ? F.maze(polys, holes, thick(o, c), { seed: D.seed, order: o.order / 100 })
        : F.fermat(polys, holes, thick(o, c), quick ? { steps: 20 } : {})
      ).map(l => ({ mode: 'line', n: o.lay || 1, closed: true, pts: l.pts }));
  function oneLine(o, holes, c, D, quick) {
    // a closed shape filled by a single line, which is then a strand or a plait
    if (o.base && !holes.length) return oneLine(o.base, holes, c, D, quick).map(l => ({ ...l, pts: l.pts.map(o.f) }));
    return once(JSON.stringify([o.pat, o.pts, thick(o, c), holes, D.seed, o.order, quick]), () =>
      fill(o, c, D, [edge(o)], holes, quick),
    );
  }
  const spun = (o, c, D, A, B, quick) =>
    once(JSON.stringify([o.pat, thick(o, c), A, B, D.seed, o.order, quick]), () => fill(o, c, D, A, B, quick)); // the same for ground that is not one plain shape
  const bend = (o, c, D, P) => {
    const [p, q] = o.pq.split(',').map(Number),
      least = clamp(c * 0.2, 4, 24),
      g =
        P.length < 3
          ? null
          : S.fillShape(P, p, q, { least, most: 1300, single: D.single, gaps: D.gaps / 100, seed: D.seed });
    if (!g) return null; // in a long shape it fades away before it is at the ends
    const Q = g.strands.flatMap(s => Array.from(s.X, (x, i) => [x, s.Y[i]]).filter((_, i) => i % 5 == 0)),
      t = max(5 * least, 0.06 * Math.sqrt(2 * abs(area(P)))),
      st = max(1, P.length >> 6);
    let n = 0,
      far = 0;
    for (let i = 0; i < P.length; i += st) {
      n++;
      if (!Q.some(z => abs(z[0] - P[i][0]) < t && abs(z[1] - P[i][1]) < t && hypot(z[0] - P[i][0], z[1] - P[i][1]) < t))
        far++;
    }
    return far > 0.15 * n ? { ...g, strands: [], short: true } : g;
  };
  function curved(o, c, D) {
    // a hyperbolic weave pressed into the shape
    if (o.base) {
      const g = curved(o.base, c, D);
      return (
        g && {
          ...g,
          strands: g.strands.map(s => {
            const X = [],
              Y = [];
            for (let i = 0; i < s.X.length; i++) {
              const p = o.f([s.X[i], s.Y[i]]);
              X.push(p[0]);
              Y.push(p[1]);
            }
            return { ...s, X, Y };
          }),
        }
      );
    }
    return once(JSON.stringify(['hyp', o.pts, o.pq, c, D.single, D.gaps, D.seed]), () => bend(o, c, D, edge(o)));
  }

  /* ---------- the whole drawing ----------
   A line marked `top` takes the ground under it from every cloth that was there before; without the mark it ends where a cloth begins. */
  function bare(L, size) {
    // lines that lie exactly under a later one are left out: they could only tangle with it
    const N = L.map(o => {
        if (o.mode != 'line') return null;
        const P = edge(o);
        return P.length ? { P, b: box(o), t: 0.22 * size(o), e: ends(o) } : null;
      }),
      on = (a, b) => {
        const st = max(1, a.P.length >> 4);
        for (let i = 0; i < a.P.length; i += st) if (K.distTo(b.P, a.P[i], b.e) > b.t) return false;
        return true;
      };
    return L.filter(
      (o, i) =>
        !N[i] ||
        !N.some(
          (q, j) =>
            j > i &&
            q &&
            q.e == N[i].e &&
            q.b.every((v, k) => abs(v - N[i].b[k]) <= q.t * 1.5) &&
            on(N[i], q) &&
            on(q, N[i]),
        ),
    );
  }
  /* A page is woven in heaps: shapes that lie apart know nothing of one another, so a new stroke only wakes the heap it touches. */
  const solved = new Map(),
    reach = (o, c) => (o.mode == 'line' ? (o.n < 2 ? 0.5 : o.n / 4 + 0.9) * c : o.mode == 'hole' ? c : 1.1 * c),
    G = 28;
  const spots = new WeakMap(),
    where = (o, c) => {
      // the squares a shape comes near, and the points of its border
      const E = rims(o),
        k = [o.mode, o.n, c, o.r, shut(o)].join(),
        h = spots.get(o.pts);
      if (h && h.k == k && h.cuts == o.cuts) return h;
      const r = reach(o, c),
        m = Math.ceil(r / G),
        on = new Set(),
        P = [];
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const l of E)
        for (let i = 0; i < l.length; i++) {
          const p = l[i];
          b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
          if (i % 3 && i < l.length - 1) continue;
          P.push(p);
          const x = Math.floor(p[0] / G),
            y = Math.floor(p[1] / G);
          for (let u = -m; u <= m; u++) for (let v = -m; v <= m; v++) on.add((x + u) * 65537 + y + v);
        }
      const w = { k, cuts: o.cuts, on, P, b: [b[0] - r, b[1] - r, b[2] + r, b[3] + r] };
      spots.set(o.pts, w);
      return w;
    };
  function heaps(all, size) {
    const W = all.map(o => where(o, size(o))),
      f = all.map((_, i) => i),
      find = i => {
        while (f[i] != i) i = f[i] = f[f[i]];
        return i;
      },
      sq = p => Math.floor(p[0] / G) * 65537 + Math.floor(p[1] / G);
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < i; j++) {
        const a = W[i],
          b = W[j];
        if (find(i) == find(j) || a.b[0] > b.b[2] || b.b[0] > a.b[2] || a.b[1] > b.b[3] || b.b[1] > a.b[3]) continue;
        const [x, y] = a.on.size < b.on.size ? [a, b] : [b, a];
        let hit = false;
        for (const s of x.on)
          if (y.on.has(s)) {
            hit = true;
            break;
          }
        if (!hit)
          for (const [q, P] of [
            [all[i], b.P],
            [all[j], a.P],
          ])
            if (q.mode != 'line' && P[0] && within(q, P[0])) hit = true;
        if (hit) f[find(i)] = find(j);
      }
    const H = new Map();
    all.forEach((o, i) => {
      const r = find(i);
      H.has(r) ? H.get(r).push(i) : H.set(r, [i]);
    });
    return [...H.values()].map(I => ({
      L: I.map(i => all[i]),
      b: I.reduce(
        (b, i) => [min(b[0], W[i].b[0]), min(b[1], W[i].b[1]), max(b[2], W[i].b[2]), max(b[3], W[i].b[3])],
        [Infinity, Infinity, -Infinity, -Infinity],
      ),
    }));
  }
  const named = new WeakMap(),
    flat = P => {
      let v = named.get(P);
      if (!v) named.set(P, (v = points(P)));
      return v;
    },
    points = P => P.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2) + (p[2] ? '!' : '')).join(' '),
    mark = (o, c) =>
      [
        o.id,
        o.mode,
        o.n,
        o.pat,
        c,
        o.lay,
        o.order,
        o.pq,
        o.closed,
        o.r,
        o.col,
        o.ang,
        o.rot,
        o.loose,
        o.top,
        o.solo,
        o.tone,
        o.flip,
        o.ghost,
        o.pat == 'motif' ? o.mot + !!o.once + !!o.hold : '',
        o.sym > 1 || o.mir,
        flat(o.pts),
        (o.cuts || []).map(k => k.r + ':' + flat(k.pts)).join('|'),
      ].join(';');
  function heap(D, h, size, quick) {
    const walls = D.walls.filter(w => w.x > h.b[0] && w.x < h.b[2] && w.y > h.b[1] && w.y < h.b[3]),
      key = [
        D.cell,
        D.seed,
        D.point,
        D.tip,
        walls.map(w => [w.x, w.y, w.s]).join('|'),
        ...h.L.map(o => mark(o, size(o))),
      ].join('\n'),
      had = solved.get(key) || (quick && solved.get('~' + key));
    if (had) {
      solved.delete(had.key);
      solved.set(had.key, had);
      return had.v;
    }
    const v = solve({ ...D, walls }, h.L, size, quick),
      k = quick ? '~' + key : key,
      e = { key: k, v };
    solved.set(k, e);
    if (solved.size > 240) solved.delete(solved.keys().next().value);
    return v;
  }
  function solve(D, all, size, quick) {
    // shapes that touch one another, woven together
    const holes = all.filter(o => o.mode == 'hole').map(edge),
      odd = o => o.mode == 'area' && !NET[o.pat] && !o.ghost,
      parts = [],
      bent = [],
      lines = new Map(),
      plain = new Set();
    let torn = false,
      short = false;
    for (const c of new Set(all.filter(odd).map(size)))
      for (let r of K.ground(all, c)) {
        // each odd one on its own ground
        const o = r.objs[0];
        if (!odd(o) || size(o) != c) continue;
        if (STAR[o.pat] && (r.cut || holes.length || o.cuts))
          r = { ...r, loops: r.loops.filter(l => !(area(l.P) > 0 && area(l.P) / l.W < 0.65 * c)) };
        const alone = r.ids.length == 1 && !r.cut && whole(o),
          outer = r.loops.filter(l => turned(l.P) == turned(biggest(r.loops).P)),
          inner = r.loops.filter(l => !outer.includes(l)),
          pts = l => l.P.slice(0, -1);
        let ok = false;
        if (STAR[o.pat]) {
          const [net, angle] = STAR[o.pat],
            a = o.f ? o.f([0, 0]) : [0, 0],
            b = o.f ? o.f([1, 0]) : [1, 0],
            q = {
              net,
              cell: c,
              angle: o.ang || angle,
              turn: (o.flip ? -1 : 1) * (o.rot || 0),
              spin: alone && o.f ? atan2(b[1] - a[1], b[0] - a[0]) : 0,
              gaps: D.gaps / 100,
              seed: D.seed,
              walls: D.walls,
              ...(o.pat == 'motif'
                ? { angle, gaps: 0, walls: [], mot: o.mot, once: !!o.once, hold: !!o.hold, flip: !!o.flip }
                : {}),
            },
            k = once('stars' + r.key + JSON.stringify(q), () => F.stars(r, q));
          ok = k.strands.length > 1;
          if (ok)
            parts.push({
              knot: k,
              cell: c,
              star: true,
              ...(o.pat == 'motif' ? { motif: true } : {}),
              objs: r.objs,
              z: max(...r.objs.map(q => all.indexOf(q))),
            });
        } else if (o.pat == 'hyp') {
          const P = edge(o),
            g =
              r.loops.length > 1 ||
              (alone &&
                holes.some(h => h.some(p => K.inside(P, p)) || P.some(p => K.inside(h, p))) &&
                r.loops.length != 1)
                ? null
                : alone && !holes.some(h => P.some(p => K.inside(h, p)))
                  ? curved(o, c, D)
                  : r.loops.length
                    ? bend(o, c, D, pts(r.loops[0]))
                    : null;
          ok = !!(g && g.strands.length);
          if (ok) bent.push({ ...g, by: whose(r.objs) });
          else if (r.loops.length > 1) torn = true;
          else if (g && g.short) short = true;
        } else {
          const l = alone
            ? oneLine(o, holes, c, D, quick)
            : outer.flatMap(u => {
                const P = pts(u),
                  w = o.fit && !o.cell ? min(c, max(12, Math.floor(Math.sqrt(abs(area(P)) / 2) / ROOM[o.pat]))) : c;
                return spun(o, w, D, [P], inner.filter(v => K.inside(P, v.P[0])).map(pts), quick)
                  .filter(
                    x =>
                      outer.length < 2 ||
                      x.pts.reduce(
                        (l, p, i) => l + hypot(p[0] - x.pts[i && i - 1][0], p[1] - x.pts[i && i - 1][1]),
                        0,
                      ) >
                        5 * w,
                  )
                  .map(x => ({ ...x, c: w }));
              });
          ok = l.length > 0;
          if (ok)
            lines.set(
              o,
              l.map(x => ({ ...x, free: true, by: whose(r.objs) })),
            );
        } // what was cut in pieces gets a line of its own in each, as fine as the piece asks for
        if (!ok && r.loops.length) r.objs.forEach(q => plain.add(q));
        r.objs.slice(1).forEach(q => lines.has(q) || lines.set(q, []));
      }
    const cells = o => {
        const l = lines.get(o) || [];
        return o.mode == 'area' && l.length && !nets(o) ? l.map(x => x.c || size(o)) : [size(o)];
      },
      nets = o => o.mode == 'area' && (NET[o.pat] || plain.has(o)),
      net = o => NET[o.pat] || (o.pat == 'hyp' ? NET.free : NET.sq),
      woven = o => o.mode != 'hole' && (o.mode != 'area' || nets(o) || (lines.get(o) || []).length),
      mains = [];
    for (const c of new Set(all.filter(woven).flatMap(cells))) {
      // everything of one size is one weave
      const objects = all.flatMap(o => {
        if (o.mode == 'hole') return [o];
        const mine = size(o) == c;
        if (o.mode != 'area') return mine ? [o] : [];
        if (nets(o)) {
          const [pat, rot] = net(o);
          return [
            {
              ...o,
              pat,
              rot: rot + ((o.flip ? -1 : 1) * (o.rot || 0) * TAU) / 360,
              turn0: rot + ((o.rot || 0) * TAU) / 360,
              ghost: !mine,
            },
          ];
        }
        return [{ ...o, ghost: true, soft: !STAR[o.pat] }, ...(lines.get(o) || []).filter(x => (x.c || size(o)) == c)];
      });
      const k = K.weave({
          cell: c,
          objects,
          gaps: D.gaps / 100,
          seed: D.seed,
          single: D.single,
          point: D.point / 100,
          tip: D.tip,
          walls: D.walls,
          quick,
        }),
        mine = all.filter(o => woven(o) && cells(o).includes(c));
      if (k.strands.length)
        mains.push({
          knot: k,
          cell: c,
          objs: mine,
          plain: mine.every(o => o.mode != 'line' || o.n != 1) && !objects.some(o => o.mode == 'line' && o.n == 1),
          z: max(...mine.map(o => all.indexOf(o) + (o.mode == 'area' ? 0 : all.length))),
        });
    }
    parts.push(...mains);
    parts.sort((a, b) => a.z - b.z);
    for (const p of parts) {
      name(p);
      p.knot.graph.E.forEach(e => (e.c = p.cell));
    }
    return { parts, bent, torn, short, line: [...lines.values()].flat(), mains };
  }
  /* A shape that stands alone is a floor of its own: what lies under it stays whole and is only hidden there, and what comes after it lies on it.
   Without such shapes a heap has a single floor, in which cloths melt together and lines run on top. */
  const alone_ = o => !!o.solo && o.mode != 'hole',
    floors = L => {
      const F = [];
      let last = null;
      for (const o of L) {
        if (o.mode == 'hole') continue;
        const k = alone_(o) ? root0(o).id : '';
        if (!last || last.k !== k) F.push((last = { k, L: [] }));
        last.L.push(o);
      }
      return F;
    };
  const cover = (o, H) =>
    H.length
      ? once(JSON.stringify(['cover', o.pts, o.cuts, o.r, o.closed, H.map(h => [h.pts, h.r])]), () =>
          K.ground([{ ...o, pat: 'sq', land: 'x' }, ...H], 20).flatMap(r => r.loops.map(l => l.P)),
        )
      : rims(o); // the ground that a shape hides, without the holes in it
  function stacked(D, h, size, quick, how = heap) {
    // a heap floor by floor, from the lowest up
    const F = floors(h.L),
      at = o => h.L.indexOf(o),
      H = h.L.filter(o => o.mode == 'hole'),
      after = o => H.filter(q => at(q) > at(o)),
      W = F.map(f => {
        const V = f.L.map(o => where(o, size(o)));
        return { V, hides: f.L.filter(o => o.mode == 'area' && !o.ghost).map(o => ({ o, b: box(o) })) };
      });
    return F.map((f, i) => {
      const v = how(D, { L: [...f.L, ...(f.k === '' ? H : after(f.L[0]))], b: h.b }, size, quick),
        up = W.slice(i + 1)
          .flatMap(w => w.hides)
          .filter(({ b }) => W[i].V.some(w => w.b[0] < b[2] && w.b[2] > b[0] && w.b[1] < b[3] && w.b[3] > b[1]))
          .map(({ o }) => cover(o, after(o)));
      const h_ = up.length ? up : undefined;
      return {
        ...v,
        parts: v.parts.map(p => ({ ...p, hide: h_, halo: i > 0 })),
        bent: up.length ? v.bent.map(g => ({ ...g, hide: up })) : v.bent,
      };
    });
  }
  function weave(D, extra, quick) {
    const size = o => sizeOf(D, o.base || o),
      all = bare(
        (extra ? [...D.o, extra] : D.o)
          .flatMap(o => copies(o, size(o)))
          .map(o =>
            o.mode == 'area'
              ? {
                  ...o,
                  land: [
                    o.pat,
                    size(o),
                    o.rot || 0,
                    o.pat == 'motif'
                      ? o.mot + !!o.once + !!o.hold
                      : STAR[o.pat]
                        ? o.ang || 0
                        : ONE.includes(o.pat)
                          ? o.lay + '-' + o.order
                          : o.pat == 'hyp'
                            ? o.pq
                            : 0,
                    o.col,
                    ...(o.solo ? [root0(o).id] : []),
                  ].join('/'),
                }
              : o,
          ),
        size,
      ).flatMap(o =>
        o.top && o.mode == 'line' && o.n > 1
          ? [
              {
                mode: 'area',
                pat: 'none',
                ghost: true,
                land: 'top',
                ...(o.solo ? { solo: true } : {}),
                tone: o.tone,
                pts: o.pts,
                closed: shut(o),
                r: (o.n / 4 + 0.1) * size(o),
                cell: size(o),
                id: o.id,
              },
              o,
            ]
          : [o],
      );
    const free = !D.gaps && !D.single && all.every(o => o.tone != null || o.ghost || o.mode == 'hole'),
      tall =
        (all.some(alone_) && all.some(o => !alone_(o))) || new Set(all.filter(alone_).map(o => root0(o).id)).size > 1,
      R = free
        ? heaps(all, size).flatMap(h =>
            tall && h.L.some(alone_) ? stacked(D, h, size, quick) : [heap(D, h, size, quick)],
          )
        : tall
          ? (() => {
              const H = heaps(all, size),
                high = H.filter(h => h.L.some(alone_)),
                low = H.filter(h => !high.includes(h)).flatMap(h => h.L),
                whole_ = (D, h) => solve(D, h.L, size, quick);
              return [
                ...(low.length ? [whole_(D, { L: all.filter(o => low.includes(o)) })] : []),
                ...high.flatMap(h => stacked(D, h, size, quick, whole_)),
              ];
            })()
          : [solve(D, all, size, quick)],
      parts = R.flatMap(r => r.parts),
      bent = R.flatMap(r => r.bent),
      mains = R.flatMap(r => r.mains),
      line = R.flatMap(r => r.line),
      torn = R.some(r => r.torn),
      short = R.some(r => r.short);
    const knot = K.join(parts.map(p => p.knot)),
      facts = [];
    knot.lines = all.flatMap(o => (o.ghost ? [] : drawn(o, size(o))));
    if (mains.length && mains.length == parts.length && mains.every(p => p.plain && p.knot.graph.E.length)) {
      const c = mains.reduce((s, p) => s + K.count(p.knot.graph), 0);
      if (c == knot.strands.length) facts.push(['Strands', `${c} followed by hand, ${c} counted from a matrix`, true]);
    }
    if (torn || short)
      facts.push([
        'Hyperbolic fill',
        torn
          ? 'It cannot go round an opening, so that shape is woven as Organic'
          : 'It fades out before the ends of a shape this long, so that shape is woven as Organic',
        null,
      ]);
    const stars = parts.filter(p => p.star && !p.motif),
      cloths = parts.filter(p => p.motif);
    if (cloths.length) {
      const X = cloths.flatMap(p => p.knot.crossings.filter(x => !x.out).map(x => p.knot.strands[x.over.k].cloth));
      facts.push([
        'Woven picture',
        `${X.length} crossings; the upright thread is on top at ${X.filter(c => c === 0).length} of them`,
        true,
      ]);
    }
    if (stars.length && !D.gaps && !D.walls.length) {
      const n = stars.reduce((s, p) => s + p.knot.crossings.filter(x => !x.out).length, 0);
      facts.push([
        'Straight strands',
        `At all ${n} crossings they go over and under in turn`,
        stars.every(p => p.knot.strands.every(s => s.passes.every((q, i) => !i || q.over != s.passes[i - 1].over))),
      ]);
    }
    if (line.length) {
      const len = line.reduce(
        (s, l) =>
          s +
          l.pts.reduce((a, p, i) => {
            const q = l.pts[(i + 1) % l.pts.length];
            return a + hypot(q[0] - p[0], q[1] - p[1]);
          }, 0),
        0,
      );
      facts.push([
        'The filling line',
        `${round(len).toLocaleString('en')} units long${line.length == 1 ? ', in one closed piece' : `, in ${line.length} closed pieces`}`,
        line.length == 1 ? true : null,
      ]);
    }
    return {
      kind: 'flat',
      knot,
      parts,
      cell: parts.length ? min(...parts.map(p => p.cell)) : D.cell,
      bent,
      torn,
      facts,
      count: [
        knot.strands.length + bent.reduce((s, g) => s + g.w.strands.length, 0),
        knot.crossings.filter(x => !x.out).length +
          bent.reduce((s, g) => s + g.w.E.filter(e => e.t >= 0 && !e.s).length, 0),
      ],
    };
  }
  const area = P => {
      let s = 0;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1];
      return s;
    },
    turned = P => area(P) > 0,
    biggest = L => L.reduce((a, b) => (abs(area(b.P)) > abs(area(a.P)) ? b : a)),
    root0 = o => o.base || o;
  const whose = L => {
    const c = L.filter(o => o.col !== '' && o.col != null);
    return root0(c.length ? c[c.length - 1] : L[L.length - 1]).id;
  }; // shapes that share a ground share a colour too: the last one chosen
  function alike(S, o, t) {
    // which strands of a shape are one another's image -> strand -> the one that stands for all of them
    const turned_ = (m, w) => {
        const c = cos(w),
          s = sin(w);
        return p => [m[0] + (p[0] - m[0]) * c - (p[1] - m[1]) * s, m[1] + (p[0] - m[0]) * s + (p[1] - m[1]) * c];
      },
      G = [],
      f = new Map(S.map(s => [s, s])),
      find = s => {
        while (f.get(s) != s) s = f.get(s);
        return s;
      },
      copies_ = o.sym > 1 || o.mir;
    if (copies_) {
      if (o.sym > 1) G.push(turned_([0, 0], TAU / o.sym));
      if (o.mir) G.push(p => [-p[0], p[1]]);
    } else {
      let n = 0,
        x = 0,
        y = 0;
      for (const s of S)
        for (let i = 1; i < s.pts.length; i++) {
          const a = s.pts[i - 1],
            b = s.pts[i],
            l = hypot(b[0] - a[0], b[1] - a[1]);
          n += l;
          x += (l * (a[0] + b[0])) / 2;
          y += (l * (a[1] + b[1])) / 2;
        }
      const m = [x / n, y / n];
      G.push(
        p => [2 * m[0] - p[0], p[1]],
        p => [p[0], 2 * m[1] - p[1]],
        ...[2, 3, 5, 8, 6].map(k => turned_(m, TAU / k)),
      );
    }
    for (const g of G)
      for (const s of S) {
        const P = [0.08, 0.27, 0.45, 0.63, 0.86].map(u => g(s.pts[Math.floor(u * (s.pts.length - 1))]));
        for (const z of S)
          if (abs(z.len - s.len) < 0.03 * s.len && find(z) != find(s) && P.every(p => K.distTo(z.pts, p, false) < t)) {
            f.set(find(z), find(s));
            break;
          }
      }
    const R = new Map(S.map(s => [s, find(s)]));
    return !copies_ && new Set(R.values()).size < 2 ? new Map() : R; // one colour for everything would be too little
  }
  function name(p) {
    // which shape does each strand belong to? the one most of it lies on
    const L = p.objs.map(o => {
        const E = rims(o),
          P = E[0] || [],
          t = o.mode == 'line' ? (o.n == 1 ? 0.2 : o.n / 4 + 0.2) * p.cell : 0;
        let b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const l of E) for (const z of l) b = [min(b[0], z[0]), min(b[1], z[1]), max(b[2], z[0]), max(b[3], z[1])];
        const e = max(t, 0.15 * p.cell);
        return {
          id: p.star ? whose(p.objs) : root0(o).id,
          on: q =>
            q[0] < b[0] - e || q[0] > b[2] + e || q[1] < b[1] - e || q[1] > b[3] + e
              ? false
              : o.mode == 'line'
                ? K.distTo(P, q, ends(o)) < t
                : within(o, q) || E.some(l => K.distTo(l, q, true) < 0.15 * p.cell),
        };
      }),
      ids = new Set(L.map(l => l.id)),
      rank = new Map();
    p.knot.strands.forEach(s => {
      if (ids.size == 1) s.by = L[0].id;
      else {
        const n = s.pts.length,
          st = max(1, n / 24),
          hits = L.map(() => 0);
        for (let i = 0; i < n; i += st)
          L.forEach((l, j) => {
            if (l.on(s.pts[i | 0])) hits[j]++;
          });
        let b = 0;
        hits.forEach((h, j) => {
          if (h >= hits[b]) b = j;
        });
        s.by = L[b].id;
      }
    });
    const own = new Map(p.objs.map(o => [root0(o).id, root0(o)])),
      kin = new Map();
    if (!p.motif)
      for (const [id, o] of own)
        if (o.tone != null) {
          const S = p.knot.strands.filter(s => s.by == id);
          if (S.length > 1 && (o.sym > 1 || o.mir || o.mode == 'area'))
            alike(S, o, 0.13 * p.cell).forEach((r, s) => kin.set(s, r));
        } // strands that a turn or a mirror carries into one another look alike
    p.knot.strands
      .map((s, i) => [s.len, i])
      .sort((a, b) => b[0] - a[0])
      .forEach(([, i]) => {
        const s = p.knot.strands[i],
          o = own.get(s.by) || {},
          t = rank.get(s.by) || { n: 0, of: new Map() },
          k = kin.get(s) || s;
        if (!t.of.has(k)) t.of.set(k, t.n++);
        rank.set(s.by, t);
        if (s.c0 === undefined) s.c0 = s.ci == null ? null : s.ci;
        s.rank = s.c0 != null ? s.c0 : t.of.get(k);
        s.ci = o.tone != null ? o.tone + s.rank : s.c0;
      }); // a stroke with a tone keeps its colours whatever comes after it
  }

  /* ---------- changing a shape by hand ---------- */
  const box = o => {
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const l of rims(o))
        for (const p of l) b = [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])];
      return b;
    },
    keep = (p, q) => (p[2] ? [q[0], q[1], 1] : [q[0], q[1]]);
  const moved = (o, f, k = 1) => ({
    pts: o.pts.map(p => keep(p, f(p))),
    ...(o.cuts ? { cuts: o.cuts.map(q => ({ r: q.r * k, pts: q.pts.map(f) })) } : {}),
    ...(o.r ? { r: o.r * k } : {}),
  }); // everything about a shape that lies somewhere
  const shift = (o, x, y) => moved(o, p => [p[0] + x, p[1] + y]),
    stretch = (o, ax, ay, sx, sy) =>
      moved(o, p => [ax + (p[0] - ax) * sx, ay + (p[1] - ay) * sy], Math.sqrt(abs(sx * sy))),
    turn = (o, m, a) => {
      const c = cos(a),
        s = sin(a);
      return moved(o, p => [
        m[0] + (p[0] - m[0]) * c - (p[1] - m[1]) * s,
        m[1] + (p[0] - m[0]) * s + (p[1] - m[1]) * c,
      ]);
    };
  function insert(o, p) {
    // a new point where the line passes closest to p -> { pts, i, d }
    const k = K.curve({ ...o, closed: shut(o) }, 3);
    if (!k) return null;
    let b = 0,
      d = Infinity,
      at = null;
    for (let i = 1; i < k.P.length; i++) {
      const u = k.P[i - 1],
        v = k.P[i],
        x = v[0] - u[0],
        y = v[1] - u[1],
        t = clamp(((p[0] - u[0]) * x + (p[1] - u[1]) * y) / (x * x + y * y || 1), 0, 1),
        q = [u[0] + t * x, u[1] + t * y],
        e = hypot(q[0] - p[0], q[1] - p[1]);
      if (e < d) {
        d = e;
        b = i - 1;
        at = q;
      }
    }
    let s = 0;
    while (s + 1 < k.from.length && k.from[s + 1] <= b) s++;
    const i = k.src[s] + 1,
      z = o.pts[k.src[s]],
      w = o.pts[k.src[(s + 1) % k.src.length]];
    return { pts: [...o.pts.slice(0, i), z[2] && w[2] ? [at[0], at[1], 1] : at, ...o.pts.slice(i)], i, d };
  }
  const drop = (o, i) => (o.pts.length > (shut(o) ? 3 : 2) ? o.pts.filter((_, j) => j != i) : null);
  function simplify(o) {
    // half as many points, always leaving out the one that is missed least; corners and ends stay
    let P = o.pts.slice();
    const goal = max(shut(o) ? 4 : 2, Math.ceil(P.length / 2));
    while (P.length > goal) {
      const n = P.length,
        cl = shut(o);
      let b = -1,
        d = Infinity;
      for (let i = 0; i < n; i++) {
        if (P[i][2] || (!cl && (!i || i == n - 1))) continue;
        const [z, a, c, y] = [-2, -1, 1, 2].map(k => (cl ? P[(i + k + n) % n] : P[clamp(i + k, 0, n - 1)])),
          m = [(9 * (a[0] + c[0]) - z[0] - y[0]) / 16, (9 * (a[1] + c[1]) - z[1] - y[1]) / 16],
          e = hypot(m[0] - P[i][0], m[1] - P[i][1]);
        if (e < d) {
          d = e;
          b = i;
        }
      }
      if (b < 0) break;
      P.splice(b, 1);
    }
    return P;
  }
  const under = (D, p, t) => {
    const L = [];
    for (let i = D.o.length - 1; i >= 0; i--) {
      const o = D.o[i],
        c = sizeOf(D, o);
      if (
        copies(o, c).some(q =>
          q.mode == 'line'
            ? K.distTo(edge(q), p, ends(q)) < (q.n * c) / 4 + t
            : within(q, p) || rims(q).some(l => K.distTo(l, p, true) < t),
        )
      )
        L.push(o);
    }
    return L;
  }; // every shape under a finger, the topmost first

  function tidy(raw) {
    // what a hand meant that holds still at the end of a stroke: a straight line, a ring, or straight sides; null when it meant something else
    if (raw.length < 5) return null;
    const f = K.fit(raw),
      a = raw[0],
      b = raw[raw.length - 1],
      Q = Math.PI / 2,
      level = (g, s, t) => {
        const q = round(g / s) * s;
        return abs(g - q) < t ? q : g;
      },
      far = (p, a, b) => {
        const l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l;
      };
    if (!f.closed) {
      const l = hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 40 || raw.some(p => far(p, a, b) > 0.07 * l)) return null;
      const g = level(atan2(b[1] - a[1], b[0] - a[0]), Q / 2, 0.07),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        x = (cos(g) * l) / 2,
        y = (sin(g) * l) / 2;
      return {
        closed: false,
        pts: [
          [m[0] - x, m[1] - y],
          [m[0] + x, m[1] + y],
        ],
      };
    }
    const P = f.pts,
      C = P.map((p, i) => (p[2] ? i : -1)).filter(i => i >= 0),
      n = C.length,
      side = i => {
        const u = P[C[i]],
          v = P[C[(i + 1) % n]],
          l = hypot(v[0] - u[0], v[1] - u[1]);
        for (let j = (C[i] + 1) % P.length; j != C[(i + 1) % n]; j = (j + 1) % P.length)
          if (far(P[j], u, v) > 0.09 * l) return 0;
        return l;
      };
    if (n > 2 && n < 9) {
      const L = C.map((_, i) => side(i));
      if (L.every(Boolean)) {
        const V = C.map(i => P[i]),
          m = [V.reduce((s, p) => s + p[0], 0) / n, V.reduce((s, p) => s + p[1], 0) / n],
          G = V.map((p, i) => atan2(V[(i + 1) % n][1] - p[1], V[(i + 1) % n][0] - p[0])),
          bend = G.map((g, i) => {
            const t = (((G[(i + 1) % n] - g) % TAU) + TAU) % TAU;
            return t > Math.PI ? t - TAU : t;
          }),
          s = Math.sign(bend[0]) || 1;
        if (n == 4 && bend.every(t => abs(t * s - Q) < 0.3)) {
          let c = 0,
            z = 0;
          G.forEach((g, i) => {
            c += L[i] * cos(4 * g);
            z += L[i] * sin(4 * g);
          });
          const g = level(atan2(z, c) / 4, Q, 0.1),
            long = abs(cos(G[0] - g)) > 0.7 ? 0 : 1;
          let w = (L[long] + L[long + 2]) / 2,
            h = (L[1 - long] + L[(3 - long) % 4]) / 2;
          if (abs(w - h) < 0.1 * max(w, h)) w = h = (w + h) / 2;
          return {
            closed: true,
            pts: [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([x, y]) => [
              m[0] + (x * w * cos(g) - y * h * sin(g)) / 2,
              m[1] + (x * w * sin(g) + y * h * cos(g)) / 2,
              1,
            ]),
          };
        }
        const R = V.map(p => hypot(p[0] - m[0], p[1] - m[1])),
          l = L.reduce((s, x) => s + x, 0) / n,
          r = R.reduce((s, x) => s + x, 0) / n;
        if (L.every(x => abs(x - l) < 0.14 * l) && R.every(x => abs(x - r) < 0.1 * r)) {
          let c = 0,
            z = 0;
          V.forEach((p, i) => {
            const g = atan2(p[1] - m[1], p[0] - m[0]) - (s * i * TAU) / n;
            c += cos(g);
            z += sin(g);
          });
          const g = level(atan2(z, c) + Q, TAU / n, 0.1) - Q;
          return {
            closed: true,
            pts: V.map((_, i) => [m[0] + r * cos(g + (s * i * TAU) / n), m[1] + r * sin(g + (s * i * TAU) / n), 1]),
          };
        }
        return { closed: true, pts: V.map(p => [p[0], p[1], 1]) };
      }
    }
    const E = K.outline({ pts: P, closed: true }),
      m = [E.reduce((s, p) => s + p[0], 0) / E.length, E.reduce((s, p) => s + p[1], 0) / E.length];
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const p of E) {
      const x = p[0] - m[0],
        y = p[1] - m[1];
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
    const g = level(atan2(2 * xy, xx - yy) / 2, Q, 0.12),
      c = cos(g),
      z = sin(g),
      U = E.map(p => (p[0] - m[0]) * c + (p[1] - m[1]) * z),
      V = E.map(p => (p[1] - m[1]) * c - (p[0] - m[0]) * z),
      u0 = min(...U),
      u1 = max(...U),
      v0 = min(...V),
      v1 = max(...V);
    let r = (u1 - u0) / 2,
      t = (v1 - v0) / 2;
    const u = (u0 + u1) / 2,
      v = (v0 + v1) / 2;
    if (
      r < 8 ||
      t < 8 ||
      E.reduce((s, _, i) => s + abs(hypot((U[i] - u) / r, (V[i] - v) / t) - 1), 0) / E.length > 0.07
    )
      return null;
    if (abs(r - t) < 0.16 * max(r, t)) r = t = (r + t) / 2;
    return {
      closed: true,
      pts: Array.from({ length: 12 }, (_, i) => {
        const x = u + r * cos((i * TAU) / 12),
          y = v + t * sin((i * TAU) / 12);
        return [m[0] + x * c - y * z, m[1] + x * z + y * c];
      }),
    };
  }

  /* ---------- an eraser ---------- */
  function parts(o, gone, least) {
    // what is left of a line when some of it is rubbed out: lines that end there
    const k = K.curve({ ...o, closed: shut(o) }, 3);
    if (!k) return [o];
    const N = k.closed ? k.P.length - 1 : k.P.length,
      G = Array.from({ length: N }, (_, i) => gone(k.P[i]));
    if (!G.includes(true)) return [o];
    const own = new Map(k.from.map((a, i) => [a, o.pts[k.src[i]]])),
      out = [];
    if (!k.closed) own.set(N - 1, o.pts[k.src[k.from.length - 1] + 1] || o.pts[o.pts.length - 1]);
    const s = k.closed ? G.indexOf(true) : 0;
    let run = [];
    const done = () => {
      if (run.length > 1) {
        let l = 0;
        for (let i = 1; i < run.length; i++)
          l += hypot(k.P[run[i]][0] - k.P[run[i - 1]][0], k.P[run[i]][1] - k.P[run[i - 1]][1]);
        if (l >= least) {
          const a = k.P[run[0]],
            b = k.P[run[run.length - 1]];
          out.push([
            a,
            ...run
              .slice(1, -1)
              .filter(i => own.has(i) && [a, b].every(e => hypot(k.P[i][0] - e[0], k.P[i][1] - e[1]) > 6))
              .map(i => own.get(i)),
            b,
          ]);
        }
      }
      run = [];
    };
    for (let z = 0; z < N; z++) {
      const i = (s + z) % N;
      if (G[i]) done();
      else run.push(i);
    }
    done();
    return out.map(pts => ({ ...o, kind: 'pen', closed: false, ...(o.n == 1 ? { loose: true } : {}), pts }));
  }
  function erase(D, path, r) {
    // everything under a stroke of the eraser goes, in every copy of a shape -> the shapes that are left
    const out = [],
      near = L => p => L.some(q => K.distTo(q, p, false) < r);
    let id = max(0, ...D.o.map(o => o.id || 0)) + 1;
    if (path.length < 2) path = [path[0], path[0]];
    for (const o of D.o) {
      const c = sizeOf(D, o),
        all = copies(o, c),
        ways = all.map(q => (q.back ? path.map(q.back) : path));
      if (o.mode == 'line') {
        const w = r + (o.n > 1 ? 0.3 : 0.2) * c,
          L = parts(o, p => ways.some(q => K.distTo(q, p, false) < w), (o.n > 1 ? 1.5 : 0.8) * c);
        L.forEach((q, i) => out.push(q === o ? o : { ...q, id: i ? id++ : o.id }));
        continue;
      }
      if (o.mode == 'graph') {
        const hit = near(ways),
          E = o.E.filter(
            ([a, b]) =>
              ![o.pts[a], o.pts[b], [(o.pts[a][0] + o.pts[b][0]) / 2, (o.pts[a][1] + o.pts[b][1]) / 2]].some(hit),
          );
        if (E.length == o.E.length) {
          out.push(o);
          continue;
        }
        if (E.length) {
          const at = new Map(),
            pts = [];
          const v = i => {
            if (!at.has(i)) {
              at.set(i, pts.length);
              pts.push(o.pts[i]);
            }
            return at.get(i);
          };
          out.push({ ...o, E: E.map(([a, b]) => [v(a), v(b)]), pts });
        }
        continue;
      }
      if (o.mode == 'hole') {
        out.push(o);
        continue;
      }
      const L = rims(o),
        hit = ways.filter(q => {
          for (let i = 0; i < q.length; i++) {
            const a = q[i],
              b = q[min(i + 1, q.length - 1)],
              n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / (r / 2)));
            for (let j = 0; j <= n; j++) {
              const p = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n];
              if (within(o, p) || L.some(l => K.distTo(l, p, true) < r * 0.8)) return true;
            }
          }
          return false;
        });
      if (!hit.length) {
        out.push(o);
        continue;
      }
      const e = { ...o, cuts: [...(o.cuts || []), ...hit.map(pts => ({ r, pts: pts.map(p => [p[0], p[1]]) }))] };
      if (K.ground([{ ...e, mode: 'area' }], c).some(g => g.loops.length)) out.push(e);
    }
    return out;
  }

  const O = {
    PATS,
    STAR,
    PQ,
    ONE,
    clean,
    sizeOf,
    room,
    thin,
    shut,
    ends,
    edge,
    rims,
    within,
    copies,
    erase,
    tidy,
    weave,
    box,
    shift,
    stretch,
    turn,
    insert,
    drop,
    simplify,
    under,
  };
  if (node) module.exports = O;
  else root.Shapes = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
