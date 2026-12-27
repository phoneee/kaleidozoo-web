/* The instruments: what can be set, what it builds, and what can be checked about it.  No drawing and no page code in here.
   build(q) -> picture: { kind: 'flat', knot, cell } | { kind: 'disc' | 'space', strands, ... } | { kind: 'spline', ... },
   always with count [strands, crossings] and facts [[what, value, true | false | null]]; a value that failed its check would show as false. */
(function (root) {
  'use strict';
  const need = n => (typeof module != 'undefined' && module.exports ? require('./' + n + '.js') : null);
  const K = need('engine') || root.Knot,
    S = need('surface') || root.Surface,
    C = need('curves') || root.Curves;
  const { min, max, abs, round, floor, hypot, PI, sin, cos } = Math,
    TAU = 2 * PI,
    gcd = K.gcd,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const num = (k, label, a, b, step = 1, unit = '') => ({ t: 'num', k, label, a, b, step, unit }),
    seg = (k, label, list) => ({ t: 'seg', k, label, list }),
    ck = (k, label) => ({ t: 'ck', k, label }),
    text = (k, label, hint) => ({ t: 'text', k, label, hint }),
    btn = (go, label) => ({ t: 'btn', go, label }),
    note = text => ({ t: 'note', text }),
    fold = (label, list) => ({ t: 'fold', label, list });
  const get = (d, k) => k.split('.').reduce((o, i) => (o == null ? o : o[i]), d),
    put = (d, k, v) => {
      const p = k.split('.'),
        l = p.pop(),
        c = { ...d };
      let o = c;
      for (const i of p) {
        o[i] = Array.isArray(o[i]) ? o[i].slice() : { ...o[i] };
        o = o[i];
      }
      o[l] = v;
      return c;
    };
  const N = (v, a, b, z) =>
      typeof v != 'boolean' && v != null && v !== '' && !Array.isArray(v) && Number.isFinite(+v) ? clamp(+v, a, b) : z,
    B = (v, z) => (typeof v == 'boolean' ? v : z),
    one = (v, list, z) => (list.includes(v) ? v : z),
    many = (n, w, s = 's') => `${n} ${w}${n == 1 ? '' : s}`;
  const alternate = L =>
    L.every(s => {
      const c = s.cross || s.passes;
      return s.open || s.closed === false || c.length < 2 || c.every((x, i) => x.over != c[(i + 1) % c.length].over);
    });
  const pick = (l, R) => l[floor(R() * l.length)];

  /* ================= Weave: over and under on any surface ================= */
  const SHAPES = { hyp: 'Hyperbolic', flat: 'Flat', ball: 'Sphere', torus: 'Torus', model: 'Model' },
    BALL = { '3,3': 'Tetrahedron', '3,4': 'Octahedron', '4,3': 'Cube', '3,5': 'Icosahedron', '5,3': 'Dodecahedron' },
    FLAT = { '4,4': 'Squares', '3,6': 'Triangles', '6,3': 'Hexagons' },
    MODEL = { football: 'Football', eight: 'Two holes', pipe: 'Knotted pipe', vase: 'Vase', file: 'My file' };
  const file = { text: '', name: '' },
    meshes = new Map();
  function meshOf(q) {
    const key =
      q.geo == 'hyp'
        ? ['h', q.p, q.q, q.size]
        : q.geo == 'flat'
          ? ['f', q.flat, q.flat == '4,4' ? [q.rows, q.cols] : q.size]
          : q.geo == 'ball'
            ? ['b', q.ball, q.cut, q.fine]
            : q.geo == 'torus'
              ? ['t', q.a, q.b]
              : ['m', q.model, q.fine, q.model == 'file' ? file.name + file.text.length : ''];
    const id = key.join('|');
    if (meshes.has(id)) return meshes.get(id);
    let m;
    if (q.geo == 'hyp') m = S.tiling(q.p, q.q, { edges: q.size });
    else if (q.geo == 'flat') {
      const [p, r] = q.flat.split(',').map(Number);
      m = p == 4 ? S.tiling(4, 4, { rect: [q.rows, q.cols] }) : S.tiling(p, r, { edges: min(q.size, 900) });
    } else if (q.geo == 'ball') {
      m = S.tiling(...q.ball.split(',').map(Number));
      if (q.cut) m = S.truncate(m);
      for (let i = 0; i < q.fine; i++) m = S.refine(m);
    } else if (q.geo == 'torus') m = S.torus(q.a, q.b, 1, 0.46);
    else {
      if (q.model == 'file') {
        if (!file.text) return { error: 'Open an OBJ file first: a mesh with vertices and faces, up to 6,000 faces.' };
        try {
          m = S.obj(file.text);
        } catch (e) {
          return { error: 'That file has no faces that can be read. Export the mesh as a plain Wavefront OBJ.' };
        }
      } else
        m =
          q.model == 'eight'
            ? S.blocks(['#####', '# # #', '#####'], q.fine, 7 + 6 * q.fine)
            : q.model == 'pipe'
              ? S.tube(
                  Array.from({ length: 54 }, (_, i) => {
                    const t = (i * TAU) / 54;
                    return [(2 + cos(3 * t)) * cos(2 * t), (2 + cos(3 * t)) * sin(2 * t), 1.15 * sin(3 * t)];
                  }),
                  6,
                  0.52,
                )
              : q.model == 'vase'
                ? S.lathe(
                    [
                      [0.34, 0.95],
                      [0.52, 0.8],
                      [0.66, 0.55],
                      [0.7, 0.25],
                      [0.6, -0.05],
                      [0.4, -0.35],
                      [0.27, -0.6],
                      [0.3, -0.8],
                      [0.44, -0.95],
                    ],
                    14,
                  )
                : S.truncate(S.tiling(3, 5));
      for (let i = 0; i < q.fine && m.F.length < 1200 && q.model != 'eight'; i++) m = S.refine(m);
    }
    const H = S.topo(m);
    m.id = id;
    m.chi = m.V.length - H.E.length + m.F.length;
    const rim = new Map();
    H.E.forEach(e => {
      if (e.t < 0) rim.set(e.a, e.b);
    });
    let holes = 0;
    while (rim.size) {
      holes++;
      let v = rim.keys().next().value;
      while (rim.has(v)) {
        const n = rim.get(v);
        rim.delete(v);
        v = n;
      }
    }
    m.holes = holes;
    m.genus = (2 - m.chi - holes) / 2;
    meshes.set(id, m);
    if (meshes.size > 12) meshes.delete(meshes.keys().next().value);
    return m;
  }
  const weave = {
    name: 'Weave',
    tip: 'Baskets on curved surfaces',
    fresh: () => ({
      geo: 'hyp',
      p: 4,
      q: 5,
      size: 700,
      flat: '4,4',
      rows: 7,
      cols: 11,
      ball: '3,5',
      cut: false,
      fine: 0,
      a: 20,
      b: 8,
      model: 'football',
      gaps: 0,
      seed: 1,
      single: false,
      band: true,
      solid: false,
      rim: true,
      open: {},
      openOn: '',
      M: null,
    }),
    clean(d) {
      const f = weave.fresh(),
        q = { ...f };
      q.geo = one(d.geo, Object.keys(SHAPES), f.geo);
      q.p = round(N(d.p, 3, 10, f.p));
      q.q = round(N(d.q, 3, 10, f.q));
      q.size = round(N(d.size, 60, 2400, f.size));
      q.flat = one(d.flat, Object.keys(FLAT), f.flat);
      q.rows = round(N(d.rows, 1, 40, f.rows));
      q.cols = round(N(d.cols, 1, 40, f.cols));
      if (q.rows * q.cols < 2) q.cols = 2;
      q.ball = one(d.ball, Object.keys(BALL), f.ball);
      q.cut = B(d.cut, false);
      q.fine = round(N(d.fine, 0, 2, 0));
      q.a = round(N(d.a, 3, 40, f.a));
      q.b = round(N(d.b, 3, 20, f.b));
      q.model = one(d.model, Object.keys(MODEL), f.model);
      if (q.model == 'file' && !file.text) q.model = 'football';
      q.gaps = N(d.gaps, 0, 100, 0);
      q.seed = round(N(d.seed, 1, 1e6, 1));
      for (const k of ['single', 'band', 'solid', 'rim']) q[k] = B(d[k], f[k]);
      if (d.open && typeof d.open == 'object' && !Array.isArray(d.open)) {
        q.open = {};
        for (const k of Object.keys(d.open).slice(0, 3000))
          if (/^\d+$/.test(k) && [0, 1, 2].includes(d.open[k])) q.open[k] = d.open[k];
        q.openOn = typeof d.openOn == 'string' ? d.openOn.slice(0, 80) : '';
      }
      if (
        Array.isArray(d.M) &&
        d.M.length == 3 &&
        d.M.every(r => Array.isArray(r) && r.length == 3 && r.every(x => Number.isFinite(x) && abs(x) < 1e4))
      )
        q.M = d.M.map(r => r.slice());
      const c = q.q;
      while ((q.p - 2) * (q.q - 2) <= 4) q.q++;
      if (c != q.q) q.open = {};
      return q;
    },
    controls(q) {
      const L = [seg('geo', 'Surface', Object.entries(SHAPES))];
      if (q.geo == 'hyp')
        L.push(
          num('p', 'Sides of a tile', 3, 10),
          num('q', 'Tiles at a corner', 3, 10),
          num('size', 'Crossings, about', 60, 2400, 20),
        );
      else if (q.geo == 'flat') {
        L.push(seg('flat', 'Tiles', Object.entries(FLAT)));
        if (q.flat == '4,4') L.push(num('rows', 'Rows', 1, 40), num('cols', 'Columns', 1, 40));
        else L.push(num('size', 'Crossings, about', 60, 2400, 20));
      } else if (q.geo == 'ball')
        L.push(
          seg('ball', 'Solid', Object.entries(BALL)),
          ck('cut', 'Cut the corners off'),
          num('fine', 'Split the tiles', 0, 2),
        );
      else if (q.geo == 'torus')
        L.push(num('a', 'Tiles round the ring', 3, 40), num('b', 'Tiles round the tube', 3, 20));
      else
        L.push(
          seg('model', 'Model', Object.entries(MODEL)),
          btn('obj', 'Open an OBJ file'),
          num('fine', 'Split the tiles', 0, 2),
        );
      L.push(num('gaps', 'Open crossings', 0, 100, 1, '%'));
      if (q.gaps) L.push(btn('dice', 'Open different ones'));
      L.push(ck('single', 'Join everything into one strand'));
      if (!q.single) L.push(ck('band', 'A colour for every band'));
      if (q.geo == 'hyp') L.push(ck('rim', 'Show the edge of the world'));
      if (!/hyp|flat/.test(q.geo)) L.push(ck('solid', 'Solid inside'));
      if (Object.keys(q.open).length) L.push(btn('unopen', 'Close the crossings opened by hand'));
      return L;
    },
    hint: q =>
      /hyp|flat/.test(q.geo)
        ? q.geo == 'hyp'
          ? 'Drag to travel. Tap a crossing to open it.'
          : 'Drag to move. Tap a crossing to open it.'
        : 'Drag to turn. Tap a crossing to open it.',
    toggle(q, e) {
      const m = meshOf(q),
        on = q.openOn == m.id ? { ...q.open } : {},
        now = weave.states(q, m)[e] || 0;
      on[e] = (now + 1) % 3;
      if (!on[e] && !q.gaps && !q.single) delete on[e];
      return { ...q, open: on, openOn: m.id };
    },
    states(q, m) {
      const st = q.gaps ? S.scatter(m, q.gaps / 100, q.seed) : S.topo(m).E.map(() => 0);
      if (q.openOn == m.id) for (const k in q.open) if (st[k] != null) st[k] = q.open[k];
      return st;
    },
    build(q) {
      const m = meshOf(q);
      if (m.error) return { kind: 'space', error: m.error, strands: [], count: [0, 0], facts: [] };
      const w = S.weave(m, {
          open: weave.states(q, m),
          single: q.single,
          steps: m.k == 2 || m.k == 1 ? (m.F.length > 500 ? 6 : 8) : 8,
        }),
        H = S.topo(m),
        shut = w.E.filter(e => e.t >= 0 && !e.s).length,
        facts = [],
        whole = !q.gaps && !q.single && !w.E.some(e => e.t >= 0 && e.s);
      if (q.geo == 'hyp')
        facts.push([
          'Curvature',
          `(${q.p} − 2)(${q.q} − 2) = ${(q.p - 2) * (q.q - 2)}, more than 4: too much for a flat sheet`,
          true,
        ]);
      if (q.geo == 'flat')
        facts.push([
          'Curvature',
          `(${q.flat[0]} − 2)(${q.flat[2]} − 2) = 4: exactly flat`,
          (q.flat[0] - 2) * (q.flat[2] - 2) == 4,
        ]);
      if (q.geo == 'ball')
        facts.push([
          'Curvature',
          `(${q.ball[0]} − 2)(${q.ball[2]} − 2) = ${(q.ball[0] - 2) * (q.ball[2] - 2)}, less than 4: it closes up`,
          (q.ball[0] - 2) * (q.ball[2] - 2) < 4,
        ]);
      if (m.k > 0)
        facts.push([
          'Corners − edges + tiles',
          `${m.V.length} − ${H.E.length} + ${m.F.length} = ${String(m.chi).replace('-', '−')}${m.holes ? '' : m.genus == 0 ? ', a ball' : m.genus == 1 ? ', one hole through it' : `, ${m.genus} holes through it`}`,
          Number.isInteger(m.genus) && m.genus >= 0,
        ]);
      if (m.genus == 0) {
        const n = S.count(m, w);
        facts.push([
          'Strands',
          `${w.strands.length} followed by hand, ${n} counted from a matrix`,
          n == w.strands.length,
        ]);
      }
      if (q.geo == 'flat' && q.flat == '4,4' && whole)
        facts.push([
          'Strands in a rectangle',
          `gcd(${q.rows}, ${q.cols}) = ${gcd(q.rows, q.cols)}`,
          gcd(q.rows, q.cols) == w.strands.length,
        ]);
      facts.push(['Over, under, over', `every strand alternates through all ${shut} crossings`, alternate(w.strands)]);
      const flat = m.k < 1,
        go = flat && q.geo == 'hyp' && whole ? S.glide(m) : null;
      let L = w.strands;
      if (q.band && !q.single) {
        L = S.split(L);
        if (go) {
          const c = S.tint(L, go(1), 60);
          L.forEach((s, i) => (s.ci = c[i]));
        } else {
          const c = L.map((s, i) => [s.pts.reduce((a, p) => a + hypot(p[0], p[1]), 0) / s.pts.length, i]).sort(
            (a, b) => a[0] - b[0],
          );
          if (flat) c.forEach(([, i], r) => (L[i].ci = r));
        }
      }
      const unit = flat ? w.size : m.k == 1 ? min(0.75 * w.size, 0.62) : 0.92 * w.size;
      return {
        kind: flat ? 'disc' : 'space',
        k: m.k,
        mesh: m,
        w,
        strands: L,
        unit,
        glide: go,
        ball: m.k == 1,
        lift: 0.13 * unit,
        solid: q.solid,
        rim: q.rim && q.geo == 'hyp',
        faces: m.k == 2 && q.solid ? m.F.map((f, i) => ({ p: f.map(v => m.V[v]), n: m.fn[i] })) : null,
        count: [w.strands.length, shut],
        facts,
        turns: q.geo == 'hyp' ? 'spin' : flat ? null : 'turn',
      };
    },
    presets: [
      ['Hyperbolic basket', { p: 4, q: 5 }, { pal: 3 }],
      ['Heptagons', { p: 7, q: 3, size: 620 }, { pal: 0 }],
      ['Six at a corner', { p: 4, q: 6, size: 900 }, { pal: 2 }],
      ['Lace with gaps', { p: 7, q: 3, size: 900, gaps: 80, seed: 4, band: false }, { pal: 1 }],
      ['One endless strand', { p: 5, q: 4, size: 600, single: true, band: false }, { pal: 0, gr: '#8f1d18' }],
      ['Borromean ball', { geo: 'ball', ball: '3,3', band: false }, { pal: 2 }],
      ['Six rings', { geo: 'ball', ball: '3,5', band: false }, { pal: 6 }],
      ['Football', { geo: 'ball', ball: '3,5', cut: true, solid: true, band: false }, { pal: 3 }],
      ['Wicker ball', { geo: 'ball', ball: '5,3', fine: 1, band: false }, { pal: 0, gr: '#17120f' }],
      ['Woven ring', { geo: 'torus', a: 24, b: 9, band: false }, { pal: 1 }],
      ['Two holes', { geo: 'model', model: 'eight', fine: 1, solid: true, band: false }, { pal: 2 }],
      ['Knotted pipe', { geo: 'model', model: 'pipe', solid: true, band: false }, { pal: 1 }],
      ['Vase', { geo: 'model', model: 'vase', band: false }, { pal: 0, gr: '#17120f' }],
      ['Flat mat', { geo: 'flat', flat: '4,4', rows: 6, cols: 9 }, { pal: 3 }],
      ['Three-way cane', { geo: 'flat', flat: '3,6', size: 260 }, { pal: 4, gr: '#fbf8f0' }],
    ],
  };

  /* ================= Ropes: curves with frieze and wheel symmetry ================= */
  const TYPES = ['p1', 'p2', 'p11m', 'p1m1', 'p2mm', 'p2mg', 'p11g'],
    WORDS = [
      ['half', 'half-turns'],
      ['upright', 'upright mirrors'],
      ['mirror', 'a mirror along the middle'],
      ['glide', 'a glide'],
    ];
  const ropes = {
    name: 'Ropes',
    tip: 'Borders and rosettes from waves',
    fresh: () => ({
      kind: 'frieze',
      type: 1,
      K: 4.48,
      x: [
        [1, -1.25, 0],
        [2, -1.53, 0],
      ],
      y: [
        [3, 1.2, 0],
        [4, 0.85, 0],
      ],
      lift: 0.8,
      reps: 8,
      bend: true,
      p: 6,
      m: 1,
      wheels: [
        { j: 0, a: 1, f: 0 },
        { j: -1, a: 0.62, f: 0 },
        { j: 1, a: 0.18, f: 0 },
      ],
    }),
    clean(d) {
      const f = ropes.fresh(),
        q = { ...f },
        row = (l, ok, s, c) => {
          const L = (Array.isArray(l) ? l : [])
            .filter(w => Array.isArray(w))
            .slice(0, 2)
            .map(w => [one(w[0], ok, ok[0]), s ? N(w[1], -2.5, 2.5, 0.5) : 0, c ? N(w[2], -2.5, 2.5, s ? 0 : 0.5) : 0]);
          while (L.length < 2) L.push([ok[L.length % ok.length], 0, 0]);
          return L;
        };
      q.kind = one(d.kind, ['frieze', 'rosette'], f.kind);
      q.type = round(N(d.type, 0, 6, f.type));
      const F = C.FRIEZES[q.type];
      q.K = N(d.K, 2, 10, f.K);
      q.x = row(d.x, F.x, F.sx, F.cx);
      q.y = row(d.y, F.y, F.sy, F.cy);
      q.lift = N(d.lift, 0, 3, f.lift);
      q.reps = round(N(d.reps, 2, 18, f.reps));
      if ((q.bend = B(d.bend, false))) q.reps = max(3, q.reps);
      if (![...q.x, ...q.y].some(w => abs(w[1]) + abs(w[2]) > 0.05)) q.y[0][F.sy ? 1 : 2] = 1;
      q.p = round(N(d.p, 2, 14, f.p));
      q.m = round(N(d.m, 1, max(1, q.p - 1), 1));
      q.wheels = (Array.isArray(d.wheels) ? d.wheels : f.wheels)
        .slice(0, 3)
        .map((w, i) => ({ j: round(N(w && w.j, -5, 5, i)), a: N(w && w.a, 0, 1, 0.5), f: N(w && w.f, 0, 360, 0) }));
      while (q.wheels.length < 3) q.wheels.push({ j: q.wheels.length, a: 0, f: 0 });
      if (q.wheels.every(w => w.a < 0.05)) q.wheels[0].a = 1;
      return q;
    },
    controls(q) {
      const L = [
        seg('kind', 'Kind', [
          ['frieze', 'Border'],
          ['rosette', 'Rosette'],
        ]),
        btn('surprise', 'Surprise me'),
      ];
      if (q.kind == 'frieze') {
        const F = C.FRIEZES[q.type];
        L.push(
          seg(
            'type',
            'Symmetry',
            TYPES.map((t, i) => [i, t]),
          ),
          note(
            `${
              F.has.half || F.has.upright || F.has.mirror || F.has.glide
                ? 'It has ' +
                  WORDS.filter(([k]) => F.has[k])
                    .map(w => w[1])
                    .join(', ')
                    .replace(/, ([^,]*)$/, ' and $1')
                : 'It repeats, and nothing more'
            }.${F.ropes == 2 ? ' Two ropes, each the other’s reflection.' : ''}`,
          ),
          seg('bend', 'Shape', [
            [false, 'Straight'],
            [true, 'Ring'],
          ]),
          num('reps', 'Repeats', q.bend ? 3 : 2, 18),
          num('K', 'Length of a repeat', 2, 10, 0.1),
        );
        if (F.ropes == 2) L.push(num('lift', 'Distance between ropes', 0, 3, 0.05));
        const wave = (ax, i) => {
          const w = q[ax][i],
            o = [
              seg(
                `${ax}.${i}.0`,
                `${ax == 'x' ? 'Sideways' : 'Up and down'}, wave ${i + 1}: turns per repeat`,
                F[ax].map(n => [n, n]),
              ),
            ];
          if (F['s' + ax]) o.push(num(`${ax}.${i}.1`, `sin ${w[0]}t`, -2.5, 2.5, 0.01));
          if (F['c' + ax]) o.push(num(`${ax}.${i}.2`, `cos ${w[0]}t`, -2.5, 2.5, 0.01));
          return o;
        };
        L.push(fold('The waves', [...wave('x', 0), ...wave('x', 1), ...wave('y', 0), ...wave('y', 1)]));
      } else {
        L.push(num('p', 'Fold symmetry', 2, 14), num('m', 'Remainder of every speed', 1, max(1, q.p - 1)));
        q.wheels.forEach((w, i) =>
          L.push(
            num(`wheels.${i}.a`, `Wheel ${i + 1}, size`, 0, 1, 0.01),
            num(`wheels.${i}.j`, `Wheel ${i + 1}, speed ${String(q.m + q.p * w.j).replace('-', '−')}`, -5, 5),
            num(`wheels.${i}.f`, `Wheel ${i + 1}, start`, 0, 360, 1, '°'),
          ),
        );
      }
      return L;
    },
    hint: () => 'Drag to move, pinch or scroll to zoom.',
    surprise(q, R = Math.random, tries) {
      if (q.kind == 'frieze') return { ...q, lift: 0.8, ...C.anyFrieze(q.type, R, tries) };
      for (let g = 0; ; g++) {
        const p = 3 + floor(R() * 8),
          ok = Array.from({ length: p - 1 }, (_, i) => i + 1).filter(m => gcd(m, p) == 1 && m < p / 2 + 1),
          m = pick(ok, R),
          J = [-3, -2, -1, 1, 2].sort(() => R() - 0.5),
          d = {
            ...q,
            p,
            m,
            wheels: [
              { j: 0, a: 1, f: 0 },
              { j: J[0], a: +(0.3 + 0.6 * R()).toFixed(2), f: 0 },
              { j: J[1], a: +(0.4 * R()).toFixed(2), f: R() < 0.5 ? 0 : round((360 * R()) / 15) * 15 },
            ],
          };
        const k = C.rosette({ ...waves(d), size: 300 });
        if (
          g > 40 ||
          (!k.clash &&
            k.crossings.length >= p &&
            k.crossings.length < 11 * p &&
            C.roomOf(k) > 26 &&
            k.crossings.every(x => x.sin > 0.25))
        )
          return d;
      }
    },
    shape(q, u) {
      const h = TAU * u;
      if (q.kind == 'rosette')
        return {
          ...waves(q),
          size: 290,
          wheels: waves(q).wheels.map((w, i) => ({ ...w, f: w.f + (i == 1 ? h : i == 2 ? -h : 0) })),
        };
      let z = 0;
      const sway = l => l.map(w => w.map((v, i) => (i ? v * (1 + 0.2 * (sin(h + 1.9 * ++z) - sin(1.9 * z))) : v)));
      return {
        type: q.type,
        K: q.K,
        x: sway(q.x),
        y: sway(q.y),
        lift: C.FRIEZES[q.type].ropes == 2 ? q.lift : 0,
        reps: q.reps,
        bend: q.bend,
        unit: q.bend ? 24 : 620 / (q.reps * q.K),
        ...(q.bend ? { out: 290 } : {}),
      };
    },
    build(q) {
      const make = u => {
          const s = ropes.shape(q, u),
            k = q.kind == 'rosette' ? C.rosette(s) : C.rope(s);
          if (k.cell == null) k.cell = 34;
          return k;
        },
        knot = make(0),
        facts = [],
        n = knot.crossings.length;
      if (q.kind == 'frieze') {
        const F = C.FRIEZES[q.type],
          s = C.friezeSymmetry({ ...ropes.shape(q, 0) }),
          found = WORDS.filter(([k]) => s[k]).map(w => w[1]);
        facts.push([
          'Symmetry measured on the curve',
          found.length ? found.join(', ') : 'only the repeat',
          WORDS.every(([k]) => !F.has[k] || s[k]),
        ]);
        if (q.bend) facts.push(['Crossings', `${n} = ${q.reps} × ${n / q.reps}`, n % q.reps == 0]);
      } else {
        const sp = q.wheels.filter(w => w.a > 0).map(w => q.m + q.p * w.j),
          f = C.rosettePoint(waves(q)),
          a = (TAU * q.m) / q.p;
        let off = 0;
        for (let i = 0; i < 40; i++) {
          const t = i * 0.157,
            A = f(t),
            Bq = f(t + TAU / q.p);
          off = max(off, hypot(Bq[0] - A[0] * cos(a) + A[1] * sin(a), Bq[1] - A[0] * sin(a) - A[1] * cos(a)));
        }
        facts.push(
          [
            'Speeds',
            `${sp.join(', ').replace(/-/g, '−')}: all ${q.m} more than a multiple of ${q.p}`,
            sp.every(s => (((s - q.m) % q.p) + q.p) % q.p == 0),
          ],
          ['A turn of 360° / ' + q.p, off < 1e-9 ? 'lands on itself' : 'misses', off < 1e-9],
        );
        if (n) facts.push(['Crossings', `${n} = ${q.p} × ${n / q.p}`, n % q.p == 0]);
      }
      facts.push([
        'Over and under',
        knot.clash ? `${knot.clash} crossings disagree` : 'two colours decide every crossing',
        !knot.clash,
      ]);
      return { kind: 'flat', knot, cell: knot.cell, count: [knot.strands.length, n], facts, morph: make };
    },
    presets: [
      [
        'Interlocked ring',
        {
          type: 1,
          K: 4.48,
          bend: true,
          reps: 8,
          x: [
            [1, -1.25, 0],
            [2, -1.53, 0],
          ],
          y: [
            [3, 1.2, 0],
            [4, 0.85, 0],
          ],
        },
        { pal: 0 },
      ],
      [
        'Two linked ropes',
        {
          type: 4,
          K: 5.27,
          bend: true,
          reps: 8,
          x: [
            [2, -1.58, 0],
            [3, 0.21, 0],
          ],
          y: [
            [1, 0, -0.47],
            [2, 0, -1.62],
          ],
          lift: 0.8,
        },
        { pal: 1 },
      ],
      [
        'Mirrored border',
        {
          type: 4,
          K: 5.42,
          bend: false,
          reps: 4,
          x: [
            [1, 0.19, 0],
            [2, -1.44, 0],
          ],
          y: [
            [1, 0, -0.4],
            [2, 0, -1.25],
          ],
          lift: 0.8,
        },
        { pal: 1, gr: '#17120f' },
      ],
      [
        'Nine-fold weave',
        {
          kind: 'rosette',
          p: 9,
          m: 5,
          wheels: [
            { j: 0, a: 1, f: 0 },
            { j: 1, a: 0.41, f: 0 },
            { j: -1, a: 0.27, f: 0 },
          ],
        },
        { pal: 0, gr: '#8f1d18' },
      ],
      [
        'Four turning ovals',
        {
          kind: 'rosette',
          p: 4,
          m: 1,
          wheels: [
            { j: 0, a: 1, f: 0 },
            { j: 1, a: 0.73, f: 0 },
            { j: -2, a: 0.16, f: 315 },
          ],
        },
        { pal: 0 },
      ],
      [
        'Gliding border',
        {
          type: 6,
          K: 4.89,
          bend: false,
          reps: 4,
          x: [
            [2, 0.6, 0.94],
            [4, -1.22, -0.11],
          ],
          y: [
            [1, -1.63, 0.7],
            [3, -1.4, -0.04],
          ],
        },
        { pal: 0 },
      ],
      [
        'Chained ring',
        {
          type: 6,
          K: 4.95,
          bend: true,
          reps: 8,
          x: [
            [2, -1.52, 0.6],
            [4, -0.16, 0.91],
          ],
          y: [
            [1, 1.08, -0.41],
            [3, -1.38, -0.23],
          ],
        },
        { pal: 0, gr: '#17120f' },
      ],
      [
        'Half-turn border',
        {
          type: 1,
          K: 4.36,
          bend: false,
          reps: 4,
          x: [
            [1, 1.67, 0],
            [2, 1.31, 0],
          ],
          y: [
            [1, -1.54, 0],
            [3, 0.33, 0],
          ],
        },
        { pal: 4, gr: '#fbf8f0' },
      ],
      [
        'Seven sails',
        {
          kind: 'rosette',
          p: 7,
          m: 1,
          wheels: [
            { j: 0, a: 1, f: 0 },
            { j: 1, a: 0.6, f: 0 },
            { j: -3, a: 0.13, f: 45 },
          ],
        },
        { pal: 0 },
      ],
      [
        'Braided ropes',
        {
          type: 2,
          K: 4.89,
          bend: true,
          reps: 8,
          x: [
            [1, -1.58, -0.05],
            [2, -0.35, 0.35],
          ],
          y: [
            [1, -0.82, 0.89],
            [2, 0.38, 0.59],
          ],
          lift: 0.8,
        },
        { pal: 1, gr: '#17120f' },
      ],
      [
        'Knots on a string',
        {
          type: 5,
          K: 4.35,
          bend: true,
          reps: 8,
          x: [
            [2, 1.54, 0],
            [4, -0.61, 0],
          ],
          y: [
            [1, -1.46, 0],
            [3, -1.01, 0],
          ],
        },
        { pal: 0, gr: '#8f1d18' },
      ],
      [
        'Five-fold whirl',
        {
          kind: 'rosette',
          p: 5,
          m: 3,
          wheels: [
            { j: 0, a: 1, f: 0 },
            { j: 1, a: 0.47, f: 0 },
            { j: -1, a: 0.12, f: 300 },
          ],
        },
        { pal: 4, gr: '#fbf8f0' },
      ],
    ],
  };
  const waves = q => ({ p: q.p, m: q.m, wheels: q.wheels.map(w => ({ j: w.j, a: w.a, f: ((w.f || 0) * PI) / 180 })) });

  /* ================= Knots: from numbers to knots ================= */
  const KNOTS = {
      frac: 'Fraction',
      pret: 'Pretzel',
      braid: 'Braid',
      torus: 'Torus',
      liss: 'Lissajous',
      cheb: 'Chebyshev',
      cable: 'Cable',
    },
    SUP = s =>
      s
        .replace(/_(\d+)/, (_, a) => [...a].map(c => '₀₁₂₃₄₅₆₇₈₉'[c]).join(''))
        .replace(/\^(\d+)/, (_, a) => [...a].map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''));
  const knots = {
    name: 'Knots',
    tip: 'From numbers to knots',
    fresh: () => ({
      kind: 'frac',
      frac: '3 1 2',
      pret: '-2 3 7',
      braid: '1 -2 1 -2 1 -2 1 -2',
      tp: 3,
      tq: 7,
      la: 3,
      lb: 4,
      lc: 7,
      fa: 8,
      fb: 40,
      ca: 4,
      cb: 5,
      cc: 7,
      bp: 2,
      bq: 3,
      cm: 3,
      ck: 1,
      view: 'space',
      M: null,
    }),
    clean(d) {
      const f = knots.fresh(),
        q = { ...f };
      q.kind = one(d.kind, Object.keys(KNOTS), f.kind);
      for (const k of ['frac', 'pret', 'braid']) q[k] = typeof d[k] == 'string' ? d[k].slice(0, 120) : f[k];
      for (const [k, a, b] of [
        ['tp', 2, 12],
        ['tq', 2, 16],
        ['la', 2, 9],
        ['lb', 2, 9],
        ['lc', 2, 15],
        ['fa', 0, 90],
        ['fb', 0, 90],
        ['ca', 3, 9],
        ['cb', 3, 11],
        ['cc', 3, 40],
        ['bp', 2, 5],
        ['bq', 2, 7],
        ['cm', 2, 6],
        ['ck', -12, 12],
      ])
        q[k] = round(N(d[k], a, b, f[k]));
      q.view = one(d.view, ['space', 'flat'], f.view);
      q.M = weave.clean({ M: d.M }).M;
      return q;
    },
    controls(q) {
      const L = [seg('kind', 'Made from', Object.entries(KNOTS))];
      if (q.kind == 'frac')
        L.push(
          text('frac', 'Twists, or a fraction', '3 1 2 or 11/3'),
          note(
            'Twist two strings, then the pair next to them, then the first pair again. A minus sign twists the other way.',
          ),
        );
      else if (q.kind == 'pret') L.push(text('pret', 'Twists in each column', '-2 3 7'));
      else if (q.kind == 'braid')
        L.push(
          text('braid', 'Braid word', '1 -2 1 -2'),
          note('2 crosses string 2 over string 3, −2 crosses it under. The ends are joined round the middle.'),
        );
      else {
        if (q.kind == 'torus')
          L.push(num('tp', 'Times round the ring', 2, 12), num('tq', 'Times round the tube', 2, 16));
        if (q.kind == 'liss')
          L.push(
            num('la', 'Swings across', 2, 9),
            num('lb', 'Swings up', 2, 9),
            num('lc', 'Swings towards you', 2, 15),
            num('fa', 'Start across', 0, 90, 1, '°'),
            num('fb', 'Start up', 0, 90, 1, '°'),
          );
        if (q.kind == 'cheb')
          L.push(
            num('ca', 'Degree across, a', 3, 9),
            num('cb', 'Degree up, b', 3, 11),
            num('cc', 'Degree towards you, c', 3, 40),
            note('The curve is x = Tₐ(t), y = T_b(t), z = T_c(t), closed by a loop that stays outside.'),
          );
        if (q.kind == 'cable')
          L.push(
            num('bp', 'Core: round the ring', 2, 5),
            num('bq', 'Core: round the tube', 2, 7),
            num('cm', 'Strands in the cable', 2, 6),
            num('ck', 'Steps of twist', -12, 12),
          );
        L.push(
          seg('view', 'Show', [
            ['space', 'In space'],
            ['flat', 'As a diagram'],
          ]),
        );
      }
      return L;
    },
    hint: q =>
      /frac|pret|braid/.test(q.kind) || q.view == 'flat'
        ? 'Drag to move, pinch or scroll to zoom.'
        : 'Drag to turn the knot.',
    build(q) {
      const bad = error => ({
          kind: 'flat',
          error,
          knot: { strands: [], crossings: [], graph: { V: [], E: [] } },
          cell: 40,
          count: [0, 0],
          facts: [],
        }),
        ints = s => (String(s).match(/-?\d+/g) || []).map(Number),
        facts = [],
        det = (k, want, how) => {
          if (k.crossings.length > 64) return;
          const d = C.determinant(k);
          facts.push([
            'Determinant',
            want == null
              ? `${d}, counted from the colouring rule`
              : `${d} counted from the drawing, ${want} from ${how}`,
            want == null ? null : d == BigInt(want),
          ]);
        },
        flat = k => ({
          kind: 'flat',
          knot: k,
          cell: k.cell || 40,
          count: [k.strands.length, k.crossings.length],
          facts,
        });
      if (q.kind == 'frac') {
        let a;
        const s = String(q.frac).trim(),
          m = s.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
        if (m) {
          if (abs(+m[1]) > 2000 || abs(+m[2]) > 2000 || !+m[1])
            return bad('Use a fraction with a top between 1 and 2000.');
          const neg = m[1] < 0 != m[2] < 0 && +m[2] != 0;
          a = C.expand(abs(m[1]), abs(m[2])).map(x => (neg ? -x : x));
        } else a = ints(s);
        if (!a.length || !/^[\d\s,./+-]+$/.test(s) || a.every(x => !x))
          return bad('Type a few whole numbers such as 2 1 1 2, or a fraction such as 21/8.');
        if (a.length > 12 || a.reduce((t, x) => t + abs(x), 0) > 40)
          return bad('That is more than 40 crossings. Try smaller numbers.');
        const k = C.rational(a),
          [p, r] = C.fraction(a),
          name = C.nameOf(a),
          low = C.crossingNumber(a);
        facts.push(
          ['Name', name ? (/_/.test(name) ? SUP(name) : name) : `beyond the table, ${low} crossings at least`, null],
          ['Fraction', `${p} / ${r}`, null],
        );
        det(k, p, 'the fraction');
        facts.push([
          'Closed strands',
          p % 2n ? `${p} is odd: one` : `${p} is even: two`,
          k.strands.length == (p % 2n ? 1 : 2),
        ]);
        if (low < k.crossings.length) facts.push(['Could be drawn with', many(low, 'crossing'), null]);
        return flat(k);
      }
      if (q.kind == 'pret') {
        const a = ints(q.pret);
        if (a.length < 2 || a.some(x => !x))
          return bad('Type at least two whole numbers other than 0, one for each column.');
        if (a.length > 9 || a.reduce((t, x) => t + abs(x), 0) > 45)
          return bad('That is more than 45 crossings. Try smaller numbers.');
        const k = C.pretzel(a),
          even = a.filter(x => x % 2 == 0).length,
          parts = even || (a.length % 2 ? 1 : 2),
          D = abs(a.reduce((s, _, j) => s + a.reduce((t, x, l) => (l == j ? t : t * x), 1), 0));
        det(k, D, 'the twists');
        facts.push([
          'Closed strands',
          even ? `${many(even, 'even column')}: ${even}` : `every column odd, ${a.length} of them: ${parts}`,
          k.strands.length == parts,
        ]);
        return flat(k);
      }
      if (q.kind == 'braid') {
        const w = C.word(q.braid);
        if (!w.length) return bad('Type a braid word such as 1 -2 1 -2.');
        if (w.length > 60 || w.some(x => abs(x) > 11)) return bad('Up to 60 letters, each between 1 and 11.');
        const n = max(...w.map(abs)) + 1,
          P = Array.from({ length: n }, (_, i) => i);
        for (const x of w) {
          const i = abs(x) - 1;
          [P[i], P[i + 1]] = [P[i + 1], P[i]];
        }
        let c = 0;
        const seen = new Set();
        P.forEach((_, i) => {
          if (seen.has(i)) return;
          c++;
          while (!seen.has(i)) {
            seen.add(i);
            i = P[i];
          }
        });
        const k = C.braid(w);
        facts.push(['Closed strands', `${many(c, 'cycle')} in the shuffle of ${n} strings`, c == k.strands.length]);
        det(k);
        return flat(k);
      }
      let L,
        up = null;
      if (q.kind == 'torus') {
        const g = gcd(q.tp, q.tq);
        L = C.torusKnot(q.tp, q.tq);
        up = C.shadow(L);
        const lo = min(q.tp * (q.tq - 1), q.tq * (q.tp - 1));
        facts.push(
          ['Closed strands', `gcd(${q.tp}, ${q.tq}) = ${g}`, g == L.length],
          ['Crossings', `${up.crossings.length} from above; ${lo} is the fewest possible`, up.crossings.length >= lo],
        );
        if (g == 1) det(up, q.tp % 2 && q.tq % 2 ? 1 : q.tp % 2 ? q.tp : q.tq, 'the two numbers');
      } else if (q.kind == 'liss') {
        const g = [gcd(q.la, q.lb), gcd(q.la, q.lc), gcd(q.lb, q.lc)];
        if (max(...g) > 1)
          return bad('No two of the three swings may share a factor, or the curve runs over itself. Try 3, 4 and 7.');
        L = C.lissajous([q.la, q.lb, q.lc], [(q.fa * PI) / 180 + 0.013, (q.fb * PI) / 180 + 0.021, 0]);
        up = C.shadow(L);
        const w = 2 * q.la * q.lb - q.la - q.lb;
        facts.push([
          'Crossings from the front',
          `2 · ${q.la} · ${q.lb} − ${q.la} − ${q.lb} = ${w}`,
          w == up.crossings.length,
        ]);
        det(up);
      } else if (q.kind == 'cheb') {
        const g = [gcd(q.ca, q.cb), gcd(q.ca, q.cc), gcd(q.cb, q.cc)];
        if (max(...g) > 1) return bad('No two of the three degrees may share a factor. Try 3, 5 and 7.');
        L = C.chebyshev(q.ca, q.cb, q.cc);
        up = C.shadow(L);
        const w = ((q.ca - 1) * (q.cb - 1)) / 2;
        facts.push(['Crossings from the front', `(${q.ca} − 1)(${q.cb} − 1) / 2 = ${w}`, w == up.crossings.length]);
        det(up);
      } else {
        const g = gcd(q.cm, abs(q.ck)) || q.cm,
          core = C.torusKnot(q.bp, q.bq)[0],
          r = (0.21 / Math.sqrt(q.cm)) * 1.05;
        L = C.cable(core, q.cm, q.ck, r);
        facts.push(['Closed strands', `gcd(${q.cm}, ${abs(q.ck)}) = ${g}`, g == L.length]);
        if (q.view == 'flat') {
          up = C.shadow(L, { cell: 26 });
          facts.push(['Crossings from above', `${up.crossings.length}`, null]);
        }
      }
      if (q.view == 'flat') return flat(up || C.shadow(L));
      const long = max(...L.map(s => s.pts.length));
      return {
        kind: 'space',
        strands: L,
        unit:
          q.kind == 'cable'
            ? 0.36 / Math.sqrt(q.cm)
            : max(
                0.06,
                min(clamp(1.5 / Math.sqrt((up ? up.crossings.length : 12) + 3), 0.15, 0.38), C.clearance(L) / 0.42),
              ),
        tube: true,
        count: [L.length, up ? up.crossings.length : 0],
        facts,
        turns: 'turn',
        long,
      };
    },
    presets: [
      ['Figure eight', { kind: 'frac', frac: '2 2' }, { pal: 0 }],
      ['Seven crossings', { kind: 'frac', frac: '2 1 1 1 2' }, { pal: 0, gr: '#8f1d18' }],
      ['From 55/34', { kind: 'frac', frac: '55/34' }, { pal: 0 }],
      ['Pretzel −2 3 7', { kind: 'pret', pret: '-2 3 7' }, { pal: 0, gr: '#17120f' }],
      ['Pretzel link', { kind: 'pret', pret: '2 3 2 3' }, { pal: 1 }],
      ['Four-turn braid', { kind: 'braid', braid: '1 -2 1 -2 1 -2 1 -2' }, { pal: 0 }],
      ['Four strings', { kind: 'braid', braid: '1 -2 3 -2 1 -2 3 -2 1 -2 3 -2' }, { pal: 2 }],
      ['Torus 3, 7', { kind: 'torus', tp: 3, tq: 7 }, { pal: 0 }],
      ['Torus link 4, 6', { kind: 'torus', tp: 4, tq: 6 }, { pal: 1 }],
      ['Lissajous 3, 4, 7', { kind: 'liss' }, { pal: 0, gr: '#17120f' }],
      ['Chebyshev 4, 5, 7', { kind: 'cheb', view: 'flat' }, { pal: 0 }],
      ['Three-ply trefoil', { kind: 'cable', bp: 2, bq: 3, cm: 3, ck: 0 }, { pal: 2 }],
      ['One-strand cable', { kind: 'cable', bp: 2, bq: 3, cm: 4, ck: 5 }, { pal: 0, gr: '#8f1d18' }],
    ],
  };

  /* ================= Splines: a straight line in the log-curvature graph ================= */
  const FAMOUS = [
      [-1, 'Clothoid'],
      [0, 'Nielsen'],
      [1, 'Log spiral'],
      [2, 'Involute'],
    ],
    loopPts = (n, f) => Array.from({ length: n }, (_, i) => f((i * TAU) / n).map(v => round(v)));
  const splines = {
    name: 'Splines',
    tip: 'Curves for the eye',
    fresh: () => ({
      pts: [
        [-240, 60],
        [-130, -170],
        [70, -120],
        [230, -30],
        [150, 160],
        [-60, 110],
      ],
      closed: true,
      al: -1,
      comb: true,
      len: 50,
      ribbon: true,
      free: false,
    }),
    clean(d) {
      const f = splines.fresh(),
        q = { ...f };
      if (Array.isArray(d.pts))
        q.pts = d.pts
          .filter(p => Array.isArray(p) && p.length > 1 && p.slice(0, 2).every(Number.isFinite))
          .slice(0, 60)
          .map(p => [clamp(p[0], -5000, 5000), clamp(p[1], -5000, 5000)]);
      q.al = N(d.al, -3, 3, f.al);
      q.len = N(d.len, 5, 100, f.len);
      for (const k of ['closed', 'comb', 'ribbon', 'free']) q[k] = B(d[k], f[k]);
      return q;
    },
    controls: q => [
      seg('al', 'Known curves', FAMOUS),
      num('al', 'Slope α', -3, 3, 0.05),
      ck('closed', 'Close the curve'),
      ck('comb', 'Show how sharply it bends'),
      ...(q.comb ? [num('len', 'Length of the comb', 5, 100)] : []),
      ck('ribbon', 'Weave it as a ribbon'),
      ck('free', 'Draw freehand instead of point by point'),
      btn('nopts', 'Start with no points'),
      btn('draw', 'Weave four strands along it'),
    ],
    hint: q =>
      q.free
        ? 'Draw a line; it becomes a few points and the fairest curve through them.'
        : 'Tap to add a point, drag to move it, double-tap to remove it.',
    build(q) {
      const P = q.pts.filter((p, i, l) => !i || hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 2),
        shut = q.closed && P.length > 2;
      if (shut && hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) <= 2) P.pop();
      if (P.length < 2)
        return {
          kind: 'spline',
          error: q.free ? 'Draw a line to begin.' : 'Tap twice to place the first two points.',
          path: [],
          pts: P,
          knot: null,
          count: [0, 0],
          facts: [],
        };
      const make = (al, how) => {
          const A = C.aesthetic(P, al, shut, how),
            path = C.trace(A, 5),
            knot = C.tieSpline(A, { cell: 40 });
          return { A, path, knot };
        },
        r = make(q.al),
        seg_ = r.A.seg,
        sl = seg_
          .map(g => C.logCurvature(g.s))
          .map((l, i) => (l.length > 5 ? [C.slope(l), seg_[i].s.alpha] : null))
          .filter(Boolean),
        own = sl.filter(s => s[1] == q.al),
        other = seg_.filter(g => g.s.alpha != q.al).length,
        facts = [];
      if (own.length) {
        const lo = min(...own.map(s => s[0])),
          hi = max(...own.map(s => s[0]));
        facts.push([
          'Slope measured on the graph',
          hi - lo < 0.006
            ? `${((lo + hi) / 2).toFixed(2)} for α = ${+q.al.toFixed(2)}`
            : `${lo.toFixed(2)} to ${hi.toFixed(2)} for α = ${+q.al.toFixed(2)}`,
          abs(lo - q.al) < 0.03 && abs(hi - q.al) < 0.03,
        ]);
      }
      facts.push([
        'Jump in bending where pieces meet',
        r.A.jump < 5e-4 ? 'none' : `${r.A.jump.toFixed(3)}, where 1 is a turn of one radian per piece`,
        r.A.jump < 5e-4 ? true : null,
      ]);
      if (other)
        facts.push([
          'Pieces drawn as a clothoid',
          `${other} of ${seg_.length}: this slope cannot turn ${other == 1 ? 'that way' : 'those ways'}`,
          null,
        ]);
      const slopeAt = u => clamp(q.al + 1.7 * sin(TAU * u), -3, 3),
        solved = new Map([[q.al.toFixed(5), C.directions(r.A)]]),
        key = i => {
          const al = slopeAt(i / 48),
            k = al.toFixed(5);
          if (!solved.has(k)) solved.set(k, C.directions(C.aesthetic(P, al, shut, true)));
          return solved.get(k);
        }; // the sweep is solved at a few moments and blended in between
      return {
        kind: 'spline',
        ...r,
        pts: P,
        closed: shut,
        cell: 40,
        comb: q.comb,
        len: q.len,
        ribbon: q.ribbon,
        count: [1, r.knot.crossings.length],
        facts,
        graph: seg_.map(g => Object.assign(C.logCurvature(g.s), { own: g.s.alpha == q.al })),
        sweep: u => {
          const f = u * 48,
            i = floor(f + 1e-9),
            w = max(0, f - i),
            a = key(i),
            b = w > 1e-6 ? key(i + 1) : a;
          return make(
            slopeAt(u),
            a.map((v, j) => v + (b[j] - v) * w),
          );
        },
      };
    },
    presets: [
      ['Pebble', {}, { pal: 0 }],
      [
        'Wave',
        {
          closed: false,
          pts: [
            [-320, 60],
            [-190, -110],
            [-40, 60],
            [90, -110],
            [230, 60],
            [330, -60],
          ],
          al: -1,
        },
        { pal: 1 },
      ],
      [
        'Spiral',
        {
          closed: false,
          al: 1,
          pts: [
            [0, 0],
            [40, -30],
            [10, -90],
            [-90, -60],
            [-110, 80],
            [60, 170],
            [260, 40],
            [210, -190],
          ],
        },
        { pal: 0, gr: '#17120f' },
      ],
      [
        'Trefoil loop',
        { al: -1, pts: loopPts(9, t => [105 * (sin(t) + 2 * sin(2 * t)), 105 * (cos(t) - 2 * cos(2 * t))]) },
        { pal: 0 },
      ],
      [
        'Ampersand',
        {
          closed: false,
          al: -0.5,
          pts: [
            [190, 220],
            [-110, -110],
            [-20, -240],
            [70, -150],
            [-160, 60],
            [-120, 210],
            [60, 190],
            [180, 0],
          ],
        },
        { pal: 0, gr: '#8f1d18' },
      ],
      [
        'Bow',
        { al: -1, len: 24, pts: loopPts(12, t => [250 * sin(t) + 70 * sin(3 * t), 133 * cos(2 * t) - 70 * cos(t)]) },
        { pal: 1 },
      ],
      [
        'Unwinding thread',
        {
          closed: false,
          al: 2,
          pts: [0.6, 1.7, 2.8, 3.9, 5, 6.1].map(t =>
            [44 * (cos(t) + t * sin(t)), 44 * (sin(t) - t * cos(t))].map(v => round(v)),
          ),
        },
        { pal: 0 },
      ],
    ],
  };

  /* ================= Grammar: a panel that grows by rules ================= */
  const RULE = {
    frame: 'Frame round a smaller panel',
    split: 'Two panels side by side',
    knot: 'A bar in the middle',
    cross: 'Four corners',
  };
  const grammar = {
    name: 'Grammar',
    tip: 'Panels that grow by rules',
    fresh: () => ({ rows: 9, cols: 13, depth: 3, seed: 4, frame: true, split: true, knot: true, cross: true }),
    clean(d) {
      const f = grammar.fresh(),
        q = { ...f };
      for (const [k, a, b] of [
        ['rows', 3, 24],
        ['cols', 3, 30],
        ['depth', 1, 7],
        ['seed', 1, 1e6],
      ])
        q[k] = round(N(d[k], a, b, f[k]));
      for (const k in RULE) q[k] = B(d[k], f[k]);
      return q;
    },
    controls: () => [
      btn('dice', 'Grow another'),
      num('rows', 'Rows of dots', 3, 24),
      num('cols', 'Columns of dots', 3, 30),
      num('depth', 'Rounds of rewriting', 1, 7),
      note('Rules it may use'),
      ...Object.entries(RULE).map(([k, t]) => ck(k, t)),
      btn('draw', 'Go on in Draw'),
    ],
    hint: () => 'Drag to move, pinch or scroll to zoom.',
    build(q) {
      const rules = Object.keys(RULE).filter(k => q[k]),
        g = C.grammar({ rows: q.rows, cols: q.cols, depth: q.depth, seed: q.seed, rules, cell: 40, frame: q.frame }),
        make = n => K.weave({ cell: 40, objects: [g.object], walls: g.steps.slice(0, n).flatMap(s => s.walls) }),
        knot = make(g.steps.length),
        c = K.count(knot.graph),
        key = w => `${round(abs(w.x))},${round(abs(w.y))},${w.s}`,
        m = new Map();
      for (const w of g.walls) {
        const k = key(w);
        m.set(k, (m.get(k) || 0) + 1);
      }
      const even = g.walls.every(w => m.get(key(w)) == (abs(w.x) > 1 ? 2 : 1) * (abs(w.y) > 1 ? 2 : 1));
      return {
        kind: 'flat',
        knot,
        cell: 40,
        g,
        count: [knot.strands.length, knot.crossings.length],
        facts: [
          ['Rules used', g.steps.map(s => s.text).join(', then '), null],
          ['Strands', `${knot.strands.length} followed by hand, ${c} counted from a matrix`, c == knot.strands.length],
          [
            'Mirrors',
            even ? 'left to right and top to bottom' : 'broken where a panel has no middle line to put a wall on',
            even ? true : null,
          ],
        ],
      };
    },
    presets: [
      ['Nested frames', { rows: 11, cols: 11, depth: 3, seed: 17 }, { pal: 2 }],
      ['Two rooms', { rows: 9, cols: 15, depth: 3, seed: 1 }, { pal: 0 }],
      ['Door', { rows: 17, cols: 9, depth: 4, seed: 10 }, { pal: 0, gr: '#8f1d18' }],
      ['Carpet', { rows: 13, cols: 19, depth: 5, seed: 11 }, { pal: 3, gr: '#17120f' }],
      ['Book cover', { rows: 19, cols: 15, depth: 5, seed: 17 }, { pal: 0, gr: '#17120f' }],
      ['Four corners', { rows: 9, cols: 9, depth: 2, seed: 6, split: false, knot: false }, { pal: 1 }],
      ['Page border', { rows: 5, cols: 24, depth: 3, seed: 6 }, { pal: 4, gr: '#fbf8f0' }],
    ],
  };

  const I = { INS: { weave, ropes, knots, splines, grammar }, get, put, file, alternate, SHAPES, TYPES, FAMOUS };
  if (typeof module != 'undefined' && module.exports) module.exports = I;
  else root.Instruments = I;
})(typeof globalThis != 'undefined' ? globalThis : this);
