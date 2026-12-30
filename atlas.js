/* The library: every family of patterns, what can be set in it, what it makes in any region, and how a picture of it is painted or written as SVG.
   part: { f: family, k: kind, p: settings, seed, ink }.   make(part, R, look) -> { layers, rule, facts, clip }
   A layer is one of
     { items, tight }            figures and lines, laid one over another
     { a, b, items, over }       one cell and the two steps with which it is repeated
     { plan, at: [[x, y, k]] }   woven strands, in one or more places
     { stages: [() => items] }   a pattern that changes while it settles */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    need = (f, g) => (node ? require(f) : root[g]);
  const K = need('../studio/engine.js', 'Knot'),
    RD = node ? require('../studio/render.js') : null,
    SH = need('../studio/objects.js', 'Shapes'),
    F = need('../studio/fills.js', 'Fills'),
    C = need('../studio/curves.js', 'Curves'),
    M = need('../studio/motifs.js', 'Motifs'),
    PR = need('../studio/prints.js', 'Prints'),
    CO = need('../studio/colour.js', 'Colour'),
    G = need('./region.js', 'Region'),
    W = need('./repeats.js', 'Repeats'),
    N = need('./wild.js', 'Wild'),
    FR = need('./friezes.js', 'Friezes'),
    PH = need('./photo.js', 'Picture'),
    TL = need('./tiles.js', 'Tiles'),
    FG = need('./figures.js', 'Figures'),
    AR = need('./art.js', 'Art'),
    WV = need('./weave.js', 'Cells'),
    FA = need('./fair.js', 'Fair'),
    LD = need('./lead.js', 'Lead'),
    BD = need('./bend.js', 'Bend');
  const album = new Map(); // the pictures that were opened: id -> { read, canvas, url }
  const { min, max, abs, floor, ceil, round, sqrt, hypot, sin, cos, atan2, PI } = Math,
    TAU = 2 * PI,
    clamp = G.clamp,
    gcd = (a, b) => (b ? gcd(b, a % b) : a);

  /* ---------- weaving, with the engine of the knot studio ---------- */
  const store = new Map(),
    once = (k, f) => {
      if (store.has(k)) {
        const v = store.get(k);
        store.delete(k);
        store.set(k, v);
        return v;
      }
      const v = f();
      store.set(k, v);
      if (store.size > 60) store.delete(store.keys().next().value);
      return v;
    };
  const OBJ = {
      kind: 'lab',
      n: 4,
      pat: 'free',
      lay: 1,
      order: 40,
      pq: '4,5',
      closed: true,
      sym: 1,
      mir: false,
      col: '',
      ang: 0,
      rot: 0,
    },
    sheet = (b, m = 0) => [
      [b[0] - m, b[1] - m, 1],
      [b[2] + m, b[1] - m, 1],
      [b[2] + m, b[3] + m, 1],
      [b[0] - m, b[3] + m, 1],
    ];
  const fitted = P => {
      const f = K.fit([...P, P[0]].map(p => [p[0], p[1]]));
      return f.pts;
    },
    idOf = R => R.id || (R.id = ++ids),
    len = P =>
      P.reduce((s, p, i) => {
        const q = P[(i + 1) % P.length];
        return s + hypot(q[0] - p[0], q[1] - p[1]);
      }, 0);
  let ids = 0;
  function woven(o, D, look) {
    // shapes for the engine -> a plan that can be painted
    const g = SH.weave({
      cell: D.cell,
      gaps: D.gaps || 0,
      seed: D.seed || 1,
      single: !!D.single,
      point: D.point == null ? 50 : D.point,
      tip: true,
      walls: (D.cuts || []).map(([x, y, s]) => ({ x, y, s: s && 3 - s })), // the engine counts them the other way round
      o: o.map((q, i) => ({ ...OBJ, id: i + 1, tone: i, cell: 0, ...q })),
    });
    if (!g.parts.length) return null;
    const L = g.parts.map(z => K.plan(z.knot, z.cell, look.st));
    return { plan: L.length > 1 ? K.stack(L) : L[0], knot: g.knot, count: g.count };
  }
  const graph = k => {
    const g = k.graph,
      V = g.V,
      at = i => (Array.isArray(V[i]) ? V[i] : (V[i] && V[i].p) || [V[i].x, V[i].y]);
    return g.E.filter(e => !e.ghost)
      .slice(0, 2400)
      .map(e => {
        try {
          return { L: [at(e.a), at(e.b)] };
        } catch (x) {
          return null;
        }
      })
      .filter(q => q && q.L.every(p => p && Number.isFinite(p[0])));
  };
  const cutOf = q => (q.f == 'free' ? [q.p.size, q.p.sym, q.p.mir] : [q.k, q.p.size, q.seed]).join(), // cuts belong to one set of crossings
    cutsOf = q => (q.cuts && q.cuts.of == cutOf(q) ? q.cuts.at : []),
    spotsOf = k => {
      const at = i => {
        const v = k.graph.V[i];
        return Array.isArray(v) ? v : (v && v.p) || [v.x, v.y];
      };
      return k.graph.E.filter(e => !e.ghost).map(e => ({
        p: (e.w || e.m).slice(0, 2),
        at: e.m.slice(0, 2),
        s: e.s && 3 - e.s,
        a: at(e.a).slice(0, 2),
        b: at(e.b).slice(0, 2),
      }));
    };
  function area(R, pat, D, look) {
    // every piece of the region woven full, holes left open
    const o = [];
    if (R.page) o.push({ mode: 'area', pat, pts: sheet(R.box, -D.cell * 0.55), ...D.o });
    else
      for (const p of G.parts(R)) {
        if (p.area < D.cell * D.cell * 1.2) continue;
        o.push({ mode: 'area', pat, pts: fitted(p.P), ...D.o });
        for (const h of p.holes) if (abs(G.areaOf(h)) > 60) o.push({ mode: 'hole', pts: fitted(h) });
      }
    return o.length ? woven(o, D, look) : null;
  }

  const puffed = (P, e) => {
      let x = 0,
        y = 0;
      const s = areaSign(P);
      return P.map((p, i) => {
        const a = P[(i + P.length - 1) % P.length],
          b = P[(i + 1) % P.length];
        let u = b[1] - a[1],
          v = a[0] - b[0];
        const l = hypot(u, v) || 1;
        return [p[0] + (s * e * u) / l, p[1] + (s * e * v) / l];
      });
    },
    areaSign = P => (G.areaOf(P) > 0 ? 1 : -1),
    poly2 = P => {
      const p = new Path2D();
      trail(p, P, true);
      return p;
    }; // a little larger, so that no seam shows
  function scaled(T) {
    const O = TL.outline(T),
      b = G.boxOf([O]),
      k = 1 / sqrt(abs(TL.areaOf(O))),
      c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const z = T.z.map((v, i) => (v - c[i % 2]) * k),
      t = { ...T, z };
    const e = TL.ends(t).c;
    t.E = T.E.map((L, i) =>
      L.map((_, j) => {
        const p = e[i],
          q = e[(i + 1) % e.length],
          f = j / (L.length - 1);
        return [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
      }),
    );
    return t;
  }
  function skinOf(t, pic, P) {
    // the photo inside a figure, bent with it
    const n = 460,
      b = G.boxOf([P]),
      e = 0.02,
      x = b[0] - e,
      y = b[1] - e,
      w = b[2] - b[0] + 2 * e,
      h = b[3] - b[1] + 2 * e,
      W1 = round(n * min(1, w / h)),
      H1 = round(n * min(1, h / w)),
      c = document.createElement('canvas'),
      f = TL.warp(P, TL.turnedBy(t.A, -t.turn)),
      F = t.F,
      g = 30,
      M = [];
    c.width = W1;
    c.height = H1;
    for (let j = 0; j <= g; j++)
      for (let i = 0; i <= g; i++) {
        const v = f([x + (w * i) / g, y + (h * j) / g]);
        M.push(Number.isFinite(v[0]) ? [v[0] / F.k + F.m[0], v[1] / F.k + F.m[1]] : [0, 0]);
      }
    const s = document.createElement('canvas'),
      z = s.getContext('2d', { willReadFrequently: true }),
      q0 = pic.canvas.width / pic.read.w;
    s.width = pic.canvas.width;
    s.height = pic.canvas.height;
    z.save();
    z.beginPath();
    trail(
      z,
      puffed(
        F.cut
          ? F.cut.map((_, i) => (i % 2 ? null : [F.cut[i] * q0, F.cut[i + 1] * q0])).filter(Boolean)
          : TL.turnedBy(t.A, -t.turn).map(v => [(v[0] / F.k + F.m[0]) * q0, (v[1] / F.k + F.m[1]) * q0]),
        -1.4 * q0,
      ),
      true,
    );
    z.clip();
    z.drawImage(pic.canvas, 0, 0);
    z.restore();
    z.globalCompositeOperation = 'destination-over';
    for (let r = 1; r < 200; r *= 1.8)
      for (let i = 0; i < 8; i++) z.drawImage(s, r * cos((i * PI) / 4), r * sin((i * PI) / 4));
    z.drawImage(pic.canvas, 0, 0); // the figure's own colours run on past its edge, so that no background shows
    const X = c.getContext('2d'),
      D = X.createImageData(W1, H1),
      S = z.getImageData(0, 0, s.width, s.height),
      q = s.width / pic.read.w;
    for (let j = 0, k = 0; j < H1; j++)
      for (let i = 0; i < W1; i++, k += 4) {
        const u = (i / W1) * g,
          v = (j / H1) * g,
          a = floor(u),
          d = floor(v),
          r = u - a,
          z = v - d,
          A = M[d * (g + 1) + a],
          B = M[d * (g + 1) + a + 1],
          C1 = M[(d + 1) * (g + 1) + a],
          E = M[(d + 1) * (g + 1) + a + 1],
          px = clamp(
            floor(q * ((A[0] * (1 - r) + B[0] * r) * (1 - z) + (C1[0] * (1 - r) + E[0] * r) * z)),
            0,
            s.width - 1,
          ),
          py = clamp(
            floor(q * ((A[1] * (1 - r) + B[1] * r) * (1 - z) + (C1[1] * (1 - r) + E[1] * r) * z)),
            0,
            s.height - 1,
          ),
          o = 4 * (py * s.width + px);
        D.data[k] = S.data[o];
        D.data[k + 1] = S.data[o + 1];
        D.data[k + 2] = S.data[o + 2];
        D.data[k + 3] = S.data[o + 3];
      }
    X.putImageData(D, 0, 0);
    return { c, x, y, w, h };
  }

  /* ---------- grown out of the shape ---------- */
  const nTones = look => palette(look).length - 1,
    roomy = R => (R.page ? 300 : G.girth(R)),
    cellFor = (R, s, d) => (R.page ? s : clamp(min(s, (roomy(R) * 0.62 * s) / d), 7, 90)); // d: the usual setting of the slider, which gives two rows of cells to a limb
  function grownKnot(R, look, o) {
    const r = WV.weave(R, { progress: look.progress, gap: 3 * look.st.g, tones: nTones(look), ...o, w: clamp((look.st.w - 0.14) / 0.4, 0, 1) });
    return r.items.length
      ? {
          layers: [{ items: r.items, tight: true }],
          clip: false,
          rule: r.rule,
          facts: [
            ['Strands', String(r.strands)],
            ['Crossings', String(r.crossings)],
          ],
          loops: r.loops,
          X: r.X,
          spots: r.spots,
        }
      : { ...plain([]), clip: false };
  }
  const stripeOf = (R, f) => G.also(R, (x, y, d) => f(x, y, d));

  /* ---------- the families ---------- */
  const num = (k, label, a, b, step, d, unit = '') => ({ k, label, a, b, step, d, unit }),
    ck = (k, label, d) => ({ k, label, d, ck: 1 }),
    pick = (k, label, list, d) => ({ k, label, list, d });
  const plain = (layers, more = {}) => ({ layers, clip: true, rule: [], facts: [], ...more }),
    says = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`;
  const cellLines = (a, b) => ({ net: [a, b] });
  const FAM = [
    {
      id: 'wall',
      name: 'Repeats',
      born: 'One small figure, copied in one of 17 ways',
      kinds: W.GROUPS.map(g => [g[0], g[4], g[3]]),
      knobs: [
        num('size', 'Size', 60, 260, 1, 130),
        num('room', 'Air between', 0, 1, 0.01, 0.3),
        num('turn', 'Turn', 0, 90, 1, 0, '°'),
      ],
      more: [pick('set', 'Figures', W.SETNAMES, 'leaves'), ck('by', 'Colour shows the copy', false)],
      gen(q, R) {
        const p = q.p,
          r = W.wall(q.k, { size: p.size, room: p.room, set: p.set, seed: q.seed, by: p.by, ink: q.ink || [] }),
          s = W.signs(q.k, p.size);
        return plain([{ a: r.a, b: r.b, items: r.items, turn: p.turn }], {
          rule: [{ signs: s, turn: p.turn }],
          facts: [
            ['Name', q.k],
            ['Copies in one cell', String(s.F.moves.length)],
            ['Turns', s.turns.length ? 'up to ' + max(...s.turns.map(t => t.n)) + '-fold' : 'none'],
            ['Mirrors', s.lines.some(l => !l.glide) ? 'yes' : 'none'],
          ],
        });
      },
      how: q => [
        'A repeat has only four moves: slide, turn, mirror, and slide with a mirror. They fit together in exactly 17 ways, and every wallpaper, cloth and tiled floor that repeats uses one of them.',
        `This one is called ${q.k}. ${W.byName[q.k][3]}. One cell holds ${says(W.byName[q.k][2].length, 'copy').replace('copys', 'copies')} of the figure.`,
      ],
      lesson: null,
    },
    {
      id: 'classic',
      name: 'Classics',
      born: 'Cloths and tiles that people know everywhere',
      kinds: W.CLASSIC.map(c => [c[0], c[1], c[5]]),
      knobs: [
        num('size', 'Size', 24, 200, 1, 78),
        num('t', 'Weight', 0, 1, 0.01, 0.45),
        num('turn', 'Turn', 0, 90, 1, 0, '°'),
        num('wide', 'Wider', 0.5, 2, 0.01, 1),
        num('lean', 'Lean', -1, 1, 0.01, 0),
      ],
      more: [],
      gen(q, R) {
        const c = W.CLASSIC.find(c => c[0] == q.k),
          s = q.p.size,
          plain_ = q.p.wide == 1 && !q.p.lean,
          go = p => [p[0] * q.p.wide + p[1] * q.p.lean * 0.7, p[1]],
          [a, b] = plain_ ? c[3](s) : c[3](s).map(go);
        return plain(
          [
            {
              a,
              b,
              items: plain_ ? c[4](s, q.p.t) : c[4](s, q.p.t).map(i => LD.bend(i, go)),
              over: !!c[6],
              tight: /cubes|hound|argyle|gingham/.test(q.k),
              turn: q.p.turn,
            },
          ],
          { rule: [{ net: [a, b], turn: q.p.turn }], facts: [['Symmetry', c[2]]] },
        );
      },
      how: q => {
        const c = W.CLASSIC.find(c => c[0] == q.k);
        return [c[5], `Its symmetry is ${c[2]}, one of the 17 that Repeats shows one by one.`];
      },
    },
    {
      id: 'star',
      name: 'Stars and baskets',
      born: 'Straight bands that cross a net of tiles',
      kinds: [
        ['basket', 'Basket'],
        ['kagome', 'Kagome'],
        ['star6', 'Six-point'],
        ['star8', 'Eight-point'],
        ['star12', 'Twelve-point'],
        ['rosette', 'Rosettes'],
      ],
      knobs: [
        num('size', 'Size', 18, 70, 1, 36),
        num('ang', 'Angle', -18, 18, 0.5, 0, '°'),
        num('turn', 'Turn', 0, 90, 1, 0, '°'),
      ],
      more: [],
      ribbon: true,
      lesson: 'Stars',
      gen(q, R, look) {
        const base = SH.STAR[q.k][1],
          b = R.box,
          c = N.mids(R),
          r = N.reach(R) + q.p.size * 2,
          box = q.p.turn
            ? [c[0] - r, c[1] - r, c[0] + r, c[1] + r]
            : [b[0] - q.p.size * 2, b[1] - q.p.size * 2, b[2] + q.p.size * 2, b[3] + q.p.size * 2];
        const O = sheet(box).map(p => [p[0], p[1]]),
          knot = F.stars(
            {
              loops:
                R.page || leadOf(q, look) == 'cut'
                  ? [{ P: [...O, O[0]] }]
                  : R.rings.map(P => ({ P: [...P.map(p => [p[0], p[1]]), P[0].slice()] })),
            },
            {
              net: SH.STAR[q.k][0],
              cell: q.p.size,
              angle: clamp(base + q.p.ang, 25, 80),
              turn: q.p.turn,
              spin: 0,
              gaps: 0,
              seed: 1,
              walls: [],
            },
          ),
          g = knot.strands.length
            ? {
                plan: K.plan(knot, q.p.size, look.st),
                knot,
                count: [knot.strands.length, knot.crossings.filter(x => !x.out).length],
              }
            : null;
        return plain(g ? [{ plan: g.plan }] : [], {
          rule: g ? graph(g.knot) : [],
          facts: g
            ? [
                ['Bands', String(g.count[0])],
                ['Crossings', String(g.count[1])],
              ]
            : [],
        });
      },
      how: () => [
        'Lay a net of tiles. From the middle of every side send two bands into the tile, both at the same angle to the side. Where they meet, they turn into stars.',
        'The angle decides everything: change it and the points of the stars grow sharp or blunt.',
      ],
    },
    {
      id: 'knot',
      name: 'Celtic knots',
      cutting: true, // with scissors
      born: 'A net with one crossing on every edge',
      kinds: [
        ['free', 'Organic'],
        ['sq', 'Square'],
        ['dia', 'Diagonal'],
        ['tri', 'Three-way'],
        ['hexa', 'Honeycomb'],
        ['ring', 'Radial'],
      ],
      knobs: [
        num('size', 'Size', 20, 90, 1, 44),
        num('gaps', 'Openings', 0, 100, 1, 0, '%'),
        num('point', 'Points', 0, 100, 1, 50, '%'),
      ],
      more: [ck('single', 'Join it all into one strand', false)],
      ribbon: true,
      dice: true,
      lesson: 'From graph to knot',
      gen(q, R, look) {
        if (!R.page || /free|tri/.test(q.k))
          return grownKnot(R, look, {
            size: cellFor(R, q.p.size, 44) * (R.page ? 0.82 : 1),
            kind: q.k == 'tri' || q.k == 'hexa' ? 'tri' : q.k == 'dia' ? 'dia' : 'sq',
            seed: q.seed,
            open: q.p.gaps / 100,
            single: q.p.single,
            cuts: cutsOf(q),
            steps: look.quick ? 6 : 16,
          });
        const g = area(
          R,
          q.k,
          {
            cell: R.page ? q.p.size : min(q.p.size, max(13, 0.62 * G.depth(R)), max(13, 0.92 * G.girth(R))),
            gaps: q.p.gaps,
            seed: q.seed,
            point: q.p.point,
            single: q.p.single,
            cuts: cutsOf(q),
          },
          look,
        );
        return g
          ? {
              layers: [{ plan: g.plan }],
              clip: false,
              spots: spotsOf(g.knot),
              rule: graph(g.knot),
              facts: [
                ['Strands', String(g.count[0])],
                ['Crossings', String(g.count[1])],
              ],
            }
          : { ...FAM[0].gen({ ...start('wall'), seed: 1 }, R), short: true };
      },
      how: () => [
        'Fill the shape with a net. Put one crossing on the middle of every edge, then follow the strands from crossing to crossing: over, under, over.',
        'It always works out, on any net. Openings cut some crossings apart, and the strands join up anew. Scissors do the same where you choose.',
      ],
    },
    {
      id: 'braid',
      name: 'Braids',
      born: 'Strands that follow a line',
      kinds: [
        ['frame', 'Round the edge'],
        ['rows', 'In rows'],
        ['wave', 'In waves'],
        ['rings', 'In rings'],
      ],
      knobs: [num('size', 'Size', 14, 60, 1, 30), num('n', 'Strands', 2, 8, 1, 4), num('rows', 'How many', 1, 9, 1, 3)],
      more: [num('turn', 'Turn', 0, 90, 1, 0, '°')],
      ribbon: true,
      lesson: 'Over and under',
      gen(q, R, look) {
        if (!R.page) {
          const T = G.depth(R),
            rows = q.p.rows,
            m = N.mids(R),
            b = R.box;
          let lanes = max(1, round(q.p.n / 2)),
            part,
            wide;
          if (q.k == 'frame') {
            const limb = min(T, 0.5 * G.girth(R)),
              n = min(rows, max(1, floor(limb / 24)));
            wide = min(q.p.size * lanes * 0.62, limb / (n + 0.2 * (n - 1) + (n > 1 || limb > 30 ? 0.3 : 0)));
            const gap = max(2, wide * 0.16);
            part = (x, y, d) => {
              const e = d - 1,
                i = clamp(floor(e / (wide + gap)), 0, n - 1),
                z = e - i * (wide + gap);
              return min(z, wide - z);
            };
          } else {
            const H = b[3] - b[1],
              a = ((q.p.turn || 0) * PI) / 180,
              gap = q.k == 'rings' ? (N.reach(R) * 1.05) / rows : H / rows;
            wide = min(gap * 0.8, q.p.size * lanes * 0.8);
            part = (x, y, d) => {
              const X = (x - m[0]) * cos(a) + (y - m[1]) * sin(a),
                Y = (y - m[1]) * cos(a) - (x - m[0]) * sin(a),
                v =
                  q.k == 'rings'
                    ? hypot(x - m[0], y - m[1])
                    : Y + H / 2 - (q.k == 'wave' ? gap * 0.24 * sin((X / N.reach(R)) * PI * 3) : 0),
                i = floor(v / gap);
              return min(d, wide / 2 - abs(v - (i + 0.5) * gap));
            };
          }
          lanes = min(lanes, max(1, floor(wide / 18)));
          return grownKnot(stripeOf(R, part), look, {
            size: max(6, (wide / lanes) * (lanes == 1 ? 1.2 : 1)),
            kind: 'sq',
            seed: q.seed,
          });
        }
        let c = q.p.size;
        const n = q.p.n;
        if (q.k == 'frame' && !R.page) {
          const all = R.rings.reduce((s, P) => s + len(P), 0);
          for (let i = 0; i < 12 && c > 9; i++) {
            const L = R.at((n / 4 + 0.5) * c).filter(P => len(P) > 7 * c);
            if (L.reduce((s, P) => s + len(P), 0) > 0.74 * all) break;
            c *= 0.86;
          }
        }
        const hw = (n / 4 + 0.38) * c,
          o = [],
          line = [];
        if (q.k == 'frame') {
          for (let i = 0, t = hw + c * 0.12; i < q.p.rows; i++, t += 2 * hw + c * 0.1) {
            const L = R.page
              ? G.depth(R) > t + c * 0.6
                ? [sheet(R.box, -t)]
                : []
              : R.at(t)
                  .filter(P => len(P) > 7 * c && abs(G.areaOf(P)) > 3 * c * c)
                  .map(fitted);
            for (const pts of L) {
              o.push({ mode: 'line', n, pts, solo: false, cell: c });
              line.push({ L: pts, closed: true });
            }
          }
          if (!o.length) {
            const s = max(8, c * 0.6);
            if (s < c - 1) return this.gen({ ...q, p: { ...q.p, size: s, n: max(2, n - 2) } }, R, look);
          }
        } else {
          const m = N.mids(R),
            Rr = N.reach(R) + 2 * hw,
            a = ((q.p.turn || 0) * PI) / 180,
            count = q.p.rows,
            b = R.box,
            H = q.p.turn ? 2 * N.reach(R) : b[3] - b[1],
            gap = q.k == 'rings' ? Rr / (count + 0.3) : H / count;
          for (let i = 0; i < count; i++) {
            if (q.k == 'rings') {
              const r = max(hw * 1.5, gap * (i + 0.55));
              o.push({ mode: 'line', n, cell: c, pts: W.ring(16, t => [m[0] + r * cos(t), m[1] + r * sin(t)]) });
            } else {
              const y = -H / 2 + gap * (i + 0.5),
                P =
                  q.k == 'rows'
                    ? [
                        [-Rr, y],
                        [Rr, y],
                      ]
                    : Array.from({ length: 33 }, (_, j) => {
                        const x = -Rr + (2 * Rr * j) / 32;
                        return [x, y + gap * 0.24 * sin((x / Rr) * PI * 3)];
                      });
              o.push({
                mode: 'line',
                n,
                cell: c,
                closed: false,
                pts: P.map(([x, y]) => [m[0] + x * cos(a) - y * sin(a), m[1] + x * sin(a) + y * cos(a)]),
              });
            }
          }
          line.push(...o.map(z => ({ L: z.pts, closed: z.closed !== false })));
        }
        const g = o.length ? woven(o, { cell: c, seed: 1 }, look) : null;
        return plain(g ? [{ plan: g.plan }] : [], {
          clip: q.k != 'frame',
          rule: line,
          facts: g
            ? [
                ['Strands', String(g.count[0])],
                ['Crossings', String(g.count[1])],
              ]
            : [],
        });
      },
      how: q => [
        `${q.p.n} strands run beside a line and change places at every step: over, under, over.`,
        'Where the line closes, the strands meet their own ends. How many separate strands there are depends on the number of steps.',
      ],
    },
    {
      id: 'border',
      name: 'Borders',
      born: 'Waves that repeat along a line, in 7 ways',
      kinds: C.FRIEZES.map((f, i) => [
        String(i),
        [
          'Slide only',
          'Half-turns',
          'Level mirror',
          'Upright mirrors',
          'Both mirrors',
          'Mirror and half-turn',
          'Footsteps',
        ][i],
        ['p1', 'p2', 'p11m', 'p1m1', 'p2mm', 'p2mg', 'p11g'][i],
      ]),
      knobs: [num('rows', 'Rows', 1, 8, 1, 4), num('v', 'Waves', 1, 8, 1, 1), num('turn', 'Turn', 0, 90, 1, 0, '°')],
      more: [],
      ribbon: true,
      lesson: 'Rope borders',
      gen(q, R, look) {
        if (!R.page) {
          const T = +q.k,
            [k, x, y, lift] = FR[T][(q.p.v - 1) % FR[T].length],
            per = k * 24,
            one = once(['rope5', q.k, q.p.v].join(), () =>
              C.rope({ type: T, K: k, x, y, lift, reps: 5, bend: false, unit: 24 }),
            ),
            B = G.boxOf(one.strands.map(z => z.pts)),
            H = B[3] - B[1] + 8,
            D = G.depth(R),
            deep = max(1, round(q.p.rows / 4)),
            s0 = min(0.8, (D * (deep > 1 ? 0.9 : 0.56)) / deep / H),
            x0 = (B[0] + B[2]) / 2 - per / 2,
            items = [];
          const mid_ = {
            strands: one.strands.map(z => {
              const pts = [],
                cum = [];
              z.pts.forEach((p, i) => {
                if (p[0] >= x0 - per * 0.9 && p[0] <= x0 + per * 1.9) {
                  pts.push(p);
                  cum.push(z.cum[i]);
                }
              });
              return { pts, cum, len: z.len, open: true };
            }),
            crossings: one.crossings.filter(z => z.p[0] >= x0 && z.p[0] < x0 + per),
            scale_: s0,
          };
          for (const W of LD.rails(R))
            for (let r = 0; r < deep; r++) {
              const n = max(1, round(W.T / (per * s0))),
                f = W.T / n / per;
              if (f > 2.6 * s0) continue;
              const v0 = (r + 0.5) * H * s0 + 1.5;
              for (let i = 0; i < min(n, 400); i++) {
                const at = p => {
                    const v = v0 + (p[1] - (B[1] + B[3]) / 2) * s0,
                      z = W.at((p[0] - x0) * f + i * per * f, v);
                    return R.d(...z) < v * 0.9 - 1.2 ? null : z;
                  },
                  wd = max(1, (5 + (14 * (look.st.w - 0.14)) / 0.32) * s0),
                  gp = max(0.6, 2.2 * s0),
                  own = LD.cord(
                    { ...mid_, strands: mid_.strands.map(z => ({ ...z })) },
                    p => (p[0] < x0 - 1 || p[0] > x0 + per + 1 ? null : at(p)),
                    wd,
                    gp,
                    1 + r,
                  ).filter(i => i.k),
                  over = LD.cord(mid_, at, wd, gp, 1 + r).filter(i => !i.k);
                items.push(...own, ...over);
              }
            }
          return {
            ...plain([{ items: [...items.filter(i => i.k), ...items.filter(i => !i.k)] }], {
              facts: [['Symmetry', this.kinds[T][2]]],
            }),
          };
        }
        const T = +q.k,
          [k, x, y, lift] = FR[T][(q.p.v - 1) % FR[T].length],
          unit = 24,
          knot = once(['rope', q.k, q.p.v].join(), () =>
            C.rope({ type: T, K: k, x, y, lift, reps: 12, bend: false, unit }),
          ),
          P = K.plan(knot, knot.cell || 34, look.st),
          hgt = P.box[3] - P.box[1] + 12,
          rows = q.p.rows,
          m = N.mids(R),
          Rr = N.reach(R),
          b = R.box,
          H = q.p.turn ? 2 * Rr : b[3] - b[1],
          s = H / rows / (hgt * 1.06),
          step = k * unit * s,
          w = 8 * step,
          at = [],
          a = ((q.p.turn || 0) * PI) / 180;
        for (let i = 0; i < rows; i++) {
          const yy = -H / 2 + (H * (i + 0.5)) / rows;
          for (let u = -ceil(Rr / w) - 0; u <= ceil(Rr / w); u++) at.push([u * w, yy, s]);
        }
        return plain(
          [
            {
              plan: P,
              at,
              turn: q.p.turn,
              about: m,
              cut: [-w / 2 / s, w / 2 / s],
              mid: [0, (P.box[1] + P.box[3]) / 2],
            },
          ],
          {
            rule: [
              {
                net: [
                  [step, 0],
                  [0, H / rows],
                ],
                turn: q.p.turn,
                about: [m[0], m[1] + (H / rows / 2) * (rows % 2)],
              },
            ],
            facts: [['Symmetry', this.kinds[T][2]]],
          },
        );
      },
      how: q => [
        'Along a line there are only seven ways to repeat. The strand is a sum of waves, and the choice of waves decides which of the seven it has.',
        `Here it is ${FAM.find(f => f.id == 'border').kinds[+q.k][1].toLowerCase()} (${FAM.find(f => f.id == 'border').kinds[+q.k][2]}).`,
      ],
    },
    {
      id: 'line',
      name: 'One line',
      born: 'A single line that fills everything',
      kinds: [
        ['spiral', 'Spiral'],
        ['maze', 'Maze'],
        ['hilbert', 'Hilbert'],
        ['gosper', 'Gosper'],
        ['arrow', 'Arrowhead'],
        ['dragon', 'Dragon'],
        ['koch', 'Snowflake'],
      ],
      knobs: [
        num('fine', 'Finer', 1, 6, 1, 4),
        num('w', 'Weight', 0, 1, 0.01, 0.45),
        num('soft', 'Softness', 0, 1, 0.01, 0.5),
      ],
      more: [ck('shade', 'Colour along the line', false)],
      lesson: 'One line',
      dice: true,
      gen(q, R, look) {
        const p = q.p;
        if (q.k == 'maze') {
          const r = WV.weave(R, {
            size: R.page
              ? [0, 80, 64, 52, 42, 33, 26][p.fine]
              : clamp(roomy(R) * [0, 0.95, 0.8, 0.66, 0.54, 0.44, 0.36][p.fine], 7, 60),
            kind: p.soft > 0.5 ? 'tri' : 'sq',
            maze: 1,
            seed: q.seed,
            w: p.w,
            steps: look.quick ? 5 : 12,
          });
          return {
            layers: [{ items: r.items, tight: true }],
            clip: false,
            rule: r.rule,
            facts: [['Lines', String(r.strands)]],
          };
        }
        if (/spiral|maze/.test(q.k)) {
          const c = [0, 62, 50, 40, 31, 24, 18][p.fine],
            st = { ...look.st, w: 0.16 + 0.5 * p.w, b: 0, g: 0, colors: p.shade ? look.flat : [look.flat[0]] },
            g = area(
              R,
              q.k,
              {
                cell: R.page ? c : min(c, max(5, G.girth(R) * [0, 0.5, 0.42, 0.34, 0.27, 0.21, 0.16][p.fine])),
                seed: q.seed,
                point: 100 - 100 * p.soft,
                o: { order: 100 - round(70 * p.soft) },
              },
              { ...look, st },
            );
          return g
            ? { layers: [{ plan: g.plan }], clip: false, rule: [], facts: [['Lines', String(g.count[0])]] }
            : plain([]);
        }
        const n = p.fine + { hilbert: 1, gosper: 0, arrow: 2, dragon: 6, koch: 0 }[q.k],
          max_ = { hilbert: 7, gosper: 5, arrow: 8, dragon: 13, koch: 5 }[q.k],
          r = N.curve(R, { kind: q.k, n: min(n, max_), w: p.w, soft: p.soft, shade: p.shade }),
          prev = n > 1 ? N.curve(R, { kind: q.k, n: min(n, max_) - 1, w: 0, soft: 0 }) : null;
        return plain([{ items: r.items, one: true }], {
          rule: prev ? prev.items.filter(i => i.L).map(i => ({ L: i.L, closed: i.closed })) : [],
          facts: [['Rounds', String(min(n, max_))]],
        });
      },
      how: q =>
        ({
          spiral: [
            'Every line keeps the same distance from the edge. The rings are cut and joined, so that one line goes in to the middle and comes out again.',
          ],
          maze: ['Grow a random tree through the shape, then walk all the way round it with one hand on the wall.'],
          hilbert: [
            'Cut a square in four and join the four with a bracket. Then do the same in each of the four, again and again.',
            'After enough rounds the line comes as near as you like to every point.',
          ],
          gosper: [
            'Seven hexagons make a larger hexagon with a ragged edge. The line visits the seven in turn, and each of them holds seven smaller ones.',
          ],
          arrow: [
            'Every step is replaced by three shorter steps that go round a corner. The line runs along the triangles of Sierpinski.',
          ],
          dragon: ['Fold a strip of paper in half many times, always the same way. Open every fold to a right angle.'],
          koch: [
            'Put a small triangle on the middle of every side. Repeat. The line grows without end, but the shape stays on the page.',
          ],
        })[q.k],
    },
    {
      id: 'quasi',
      name: 'Never the same',
      born: 'Tiles that cover the page without repeating',
      kinds: [
        ['penrose', 'Penrose'],
        ['curves', 'Penrose curves'],
        ['folds', 'Many-fold'],
        ['arcs', 'Truchet arcs'],
        ['slants', 'Slanted lines'],
        ['halves', 'Half squares'],
        ['many', 'Large and small'],
      ],
      knobs: [
        num('size', 'Size', 14, 80, 1, 34),
        num('w', 'Weight', 0, 1, 0.01, 0.35),
        num('n', 'Directions', 4, 13, 1, 7),
      ],
      alt: {
        arcs: ['order', 'Order', 0, 1, 0.01, 0],
        slants: ['order', 'Order', 0, 1, 0.01, 0],
        halves: ['order', 'Order', 0, 1, 0.01, 0.3],
        many: ['order', 'Smaller pieces', 0, 1, 0.01, 0.5],
        penrose: ['slide', 'Slide', 0, 1, 0.005, 0.35],
        curves: ['slide', 'Slide', 0, 1, 0.005, 0.35],
      },
      more: [],
      dice: true,
      gen(q, R) {
        const p = q.p;
        if (/penrose|curves|folds/.test(q.k)) {
          const r = N.penrose(R, {
              n: q.k == 'folds' ? p.n : 5,
              size: p.size,
              gap: q.k == 'curves' ? 0 : p.w * p.size * 0.3,
              draw: q.k == 'curves' ? 'curves' : '',
              w: p.size * (0.06 + 0.4 * p.w),
              slide: q.k == 'folds' ? 0.35 : p.slide,
              seed: q.seed,
            }),
            L = r.lines,
            rule = [],
            far = N.reach(R);
          for (let i = 0; i < L.E.length; i++)
            for (let a = -L.m; a <= L.m; a++) {
              const e = L.E[i],
                d = (a - L.g[i]) * L.scale;
              if (abs(d) > far) continue;
              const h = sqrt(far * far - d * d);
              rule.push({
                L: [
                  [L.c[0] + e[0] * d - e[1] * h, L.c[1] + e[1] * d + e[0] * h],
                  [L.c[0] + e[0] * d + e[1] * h, L.c[1] + e[1] * d - e[0] * h],
                ],
              });
            }
          return plain([{ items: r.items, tight: r.tight }], {
            rule,
            facts: [['Tiles', String(r.items.filter(i => i.P).length)]],
          });
        }
        const r = N.truchet(R, { kind: q.k, size: p.size, w: p.w, order: p.order, seed: q.seed, two: true }),
          s = p.size;
        return plain([{ items: r.items, tight: r.tight }], {
          rule:
            q.k == 'many'
              ? []
              : [
                  {
                    net: [
                      [s, 0],
                      [0, s],
                    ],
                  },
                ],
          facts: [['Tiles', String(round(((R.box[2] - R.box[0]) * (R.box[3] - R.box[1])) / s / s))]],
        });
      },
      how: q =>
        /penrose|curves/.test(q.k)
          ? [
              'Draw five sets of parallel lines in five directions. Wherever two lines cross, lay a diamond. There are only two kinds, a thick one and a thin one.',
              'The tiles fit without a gap, and yet the pattern never repeats. There are about 1.618 thick ones for every thin one.',
            ]
          : q.k == 'folds'
            ? [
                `The same as Penrose, with lines in ${q.p.n} directions instead of five. Every crossing of two lines becomes one diamond.`,
              ]
            : q.k == 'many'
              ? [
                  'Tiles in three sizes, each half as large as the one before. The colours change places with every size, and the lines still meet.',
                ]
              : [
                  'One square tile, turned at random. The lines always meet at the edges, so that chance alone draws long paths.',
                  'Move Order to the right and a rule takes the place of chance.',
                ],
    },
    {
      id: 'nature',
      name: 'Nature',
      born: 'Patterns that sort themselves out',
      kinds: [
        ['cells', 'Cells'],
        ['pebbles', 'Pebbles'],
        ['ripples', 'Ripples'],
        ['spots', 'Animal spots'],
        ['stripes', 'Zebra'],
        ['maze', 'Coral'],
        ['cracks', 'Dry mud'],
        ['hills', 'Map lines'],
        ['wood', 'Wood grain'],
      ],
      knobs: [
        num('size', 'Size', 18, 110, 1, 48),
        num('w', 'Weight', 0, 1, 0.01, 0.35),
        num('even', 'Evenness', 0, 1, 0.01, 0.5),
      ],
      more: [],
      extra: {
        cells: [num('round', 'Round corners', 0, 1, 0.01, 0.08)],
        pebbles: [num('round', 'Round corners', 0, 1, 0.01, 0.95)],
        ripples: [num('round', 'Round corners', 0, 1, 0.01, 0.95)],
        stripes: [num('turn', 'Direction', 0, 180, 1, 70, '°')],
        hills: [num('levels', 'Heights', 3, 24, 1, 13)],
        wood: [num('levels', 'Rings', 4, 30, 1, 14)],
      },
      dice: true,
      gen(q, R, look) {
        const p = q.p;
        if (/cells|pebbles|ripples/.test(q.k)) {
          const r = N.voronoi(R, {
            size: p.size,
            even: p.even,
            gap: 1 + p.w * p.size * 0.34,
            round: p.round,
            kind: q.k == 'ripples' ? 'rings' : '',
            seed: q.seed,
          });
          return plain([{ items: r.items }], {
            rule: r.seeds.map(s => ({ dot: s })),
            facts: [['Cells', String(r.seeds.length)]],
          });
        }
        if (/spots|stripes|maze/.test(q.k)) {
          const r = N.turing(R, {
            size: p.size,
            bias: (q.k == 'spots' ? -0.8 : 0) + (p.w - 0.35) * 1.3,
            flow: q.k == 'stripes' ? 0.35 + 0.65 * p.even : 0,
            turn: p.turn,
            seed: q.seed,
            quick: look.quick,
          });
          const m = N.mids(R);
          return plain([{ items: r.items, stages: r.stages }], {
            rule: [{ L: N.arc(...m, p.size * 0.26, 0, TAU, 40) }, { L: N.arc(...m, p.size * 0.55, 0, TAU, 40) }],
          });
        }
        if (q.k == 'cracks')
          return plain([
            {
              items: N.cracks(R, { size: p.size, gap: 2 + p.w * p.size * 0.4, even: p.even, round: 0.25, seed: q.seed })
                .items,
            },
          ]);
        return plain([
          {
            items: N.hills(R, {
              size: p.size * 1.5,
              n: p.levels,
              fill: p.even > 0.5 == (q.k != 'wood'),
              w: 1.4 + p.w * 11,
              kind: q.k,
              seed: q.seed,
            }).items,
          },
        ]);
      },
      how: q =>
        ({
          cells: [
            'Drop seeds at random. Every point on the page belongs to the nearest one.',
            'Evenness moves each seed to the middle of its cell, again and again, until the cells look like a honeycomb that is not quite sure.',
          ],
          pebbles: ['The cells of nearest seeds, with their corners worn round.'],
          ripples: ['The cells of nearest seeds, drawn again and again further in.'],
          spots: [
            'Close by, a coloured spot helps its neighbours to take colour. Further away it stops them. Start from noise, and spots appear at an even distance.',
            'Alan Turing proposed this in 1952 as a reason for the coats of animals.',
          ],
          stripes: ['The same rule as the spots, with help that reaches further along one direction.'],
          maze: [
            'The same rule as the spots, with help and hindrance in balance. The pattern cannot decide where to stop.',
          ],
          cracks: [
            'A drying sheet splits across its longest direction. Each half splits again. The oldest cracks are the widest.',
          ],
          hills: ['A landscape made of smooth noise, cut at even heights like a map.'],
          wood: ['Rings drawn out along one direction, with noise to bend them.'],
        })[q.k],
    },
    {
      id: 'grow',
      name: 'Plants',
      born: 'Stems that branch until the shape is full',
      kinds: [
        ['vine', 'Climber'],
        ['sprigs', 'Sprigs'],
        ['scroll', 'Scrolls'],
        ['veins', 'Leaf veins'],
        ['sun', 'Sunflower'],
        ['petals', 'Dahlia'],
        ['tree', 'Tree'],
      ],
      knobs: [
        num('size', 'Size', 14, 90, 1, 34),
        num('w', 'Weight', 0, 1, 0.01, 0.4),
        num('leaf', 'Leaves', 0, 1, 0.01, 0.55),
      ],
      alt: {
        sun: ['angle', 'Angle', 90, 145, 0.05, 137.5, '°'],
        petals: ['angle', 'Angle', 90, 145, 0.05, 137.5, '°'],
        sprigs: ['loose', 'Disorder', 0, 1, 0.01, 0.3],
        tree: ['angle', 'Angle', 8, 60, 1, 24, '°'],
        veins: ['leaf', 'Buds', 0, 1, 0.01, 0],
      },
      extra: {
        scroll: [num('curl', 'Curl', 0.2, 0.9, 0.01, 0.5)],
        tree: [num('free', 'Disorder', 0, 1, 0.01, 0.55)],
      },
      more: [],
      dice: true,
      gen(q, R) {
        const p = q.p,
          s = q.seed;
        if (q.k == 'vine' || q.k == 'veins') {
          const r = N.veins(R, {
            size: max(9, R.page ? p.size : min(p.size, G.girth(R) * 0.8)),
            w: 0.8 + 2.2 * p.w,
            leaf: q.k == 'veins' ? p.leaf * 0.5 : p.leaf,
            from: q.k == 'veins' ? 'middle' : 'foot',
            seed: s,
          });
          return plain([{ items: r.items }], { facts: [['Pieces', String(r.items.length)]] });
        }
        if (q.k == 'sprigs')
          return plain([{ items: N.sprigs(R, { size: p.size * 2.3, loose: p.loose, w: p.w, seed: s }).items }]);
        if (q.k == 'scroll')
          return plain([
            { items: N.scrolls(R, { size: p.size * 1.7, w: p.w * 1.3, curl: p.curl, leaf: p.leaf }).items },
          ]);
        if (q.k == 'tree')
          return plain([
            {
              items: N.trees(R, {
                depth: clamp(round(11 - p.size / 11), 4, 10),
                angle: p.angle,
                loose: p.free,
                leaf: p.w * 2,
                seed: s,
              }).items,
            },
          ]);
        const r = N.sunflower(R, {
            size: p.size * 0.62,
            angle: p.angle,
            fill: p.w,
            kind: q.k == 'petals' ? 'petals' : '',
          }),
          m = N.mids(R),
          z = p.size * 0.62 * 0.56;
        return plain([{ items: r.items }], {
          rule: [
            {
              L: Array.from({ length: 22 }, (_, i) => {
                const a = (i * p.angle * PI) / 180,
                  d = z * sqrt(i + 0.5);
                return [m[0] + d * cos(a), m[1] + d * sin(a)];
              }),
            },
          ],
          facts: [['Seeds', String(r.items.length)]],
        });
      },
      how: q =>
        ({
          vine: [
            'Scatter places over the shape. The plant always reaches next for one that is near, and not too far from its root.',
            'So it finds its own way into every corner, whatever the shape.',
          ],
          veins: ['The same rule as the climber, starting in the middle and without leaves.'],
          sprigs: ['Large plants are thrown down first, then smaller ones, each only where it touches nothing.'],
          scroll: ['A wave for the stem. In every bend a spiral turns the other way.'],
          sun: [
            'Every new seed sits one and the same angle further round, and a little further out.',
            'The golden angle is about 137.508°. At the rounded value of 137.5°, the direction repeats after 144 steps.',
          ],
          petals: ['The rule of the sunflower, with petals instead of seeds.'],
          tree: ['A branch ends in smaller branches, and each of those does the same.'],
        })[q.k],
    },
    {
      id: 'number',
      name: 'Knots from numbers',
      born: 'Two whole numbers make a closed knot',
      kinds: [
        ['torus', 'Round a ring'],
        ['liss', 'Swings'],
        ['frac', 'Fractions'],
        ['cheb', 'Zigzags'],
        ['pret', 'Pretzels'],
        ['plait', 'Closed braids'],
      ],
      knobs: [
        num('a', 'First number', 2, 13, 1, 3),
        num('b', 'Second number', 2, 13, 1, 7),
        num('n', 'How many', 1, 6, 1, 1),
      ],
      more: [num('size', 'Ribbon', 60, 220, 1, 130, '%')],
      ribbon: true,
      lesson: 'Fractions',
      gen(q, R, look) {
        const A = q.p.a,
          B = q.p.b,
          co = (x, y) => {
            while (gcd(x, y) > 1) y++;
            return y;
          };
        const [knot, name] = once(['num', q.k, A, B].join(), () => {
          let k, t;
          if (q.k == 'torus') {
            const a = min(A, 9);
            t = `${a} times round the ring, ${B} times round the tube`;
            k = C.shadow(C.torusKnot(a, B));
          } else if (q.k == 'liss') {
            const a = min(A, 7),
              b = co(a, min(max(B, 3), 9));
            let c = max(a, b) + 1;
            while (gcd(c, a) > 1 || gcd(c, b) > 1) c++;
            t = `${a} swings across, ${b} up, ${c} towards you`;
            k = C.shadow(C.lissajous([a, b, c], [0.35, 0.72, 0]));
          } else if (q.k == 'cheb') {
            const a = clamp(A, 3, 8),
              b = co(a, clamp(B, 4, 11));
            let c = max(a, b) + 1;
            while (gcd(c, a) > 1 || gcd(c, b) > 1) c++;
            t = `degrees ${a}, ${b} and ${c}`;
            k = C.shadow(C.chebyshev(a, b, c));
          } else if (q.k == 'pret') {
            t = `columns of 2, ${A} and ${B} twists`;
            k = C.pretzel([-2, A, B]);
          } else if (q.k == 'plait') {
            const n = clamp(A, 3, 6);
            t = `${n} strings, ${B} rounds of the plait`;
            k = C.braid(Array.from({ length: B * (n - 1) }, (_, i) => ((i % (n - 1)) + 1) * (i % (n - 1) % 2 ? -1 : 1)));
          } else {
            const p = max(3, A * B + 1),
              r = co(p, max(2, A));
            t = `the fraction ${p}/${r}`;
            k = C.rational(C.expand(p, r));
          }
          if (/torus|liss|cheb/.test(q.k)) {
            // no two strands closer than they need to be, no bend tighter than it must be
            const L = FA.eased(k);
            if (L) {
              const z = C.tie(
                L.map(P => {
                  const n = P.length;
                  return {
                    a: 0,
                    b: n,
                    n,
                    closed: true,
                    f: t => {
                      t = ((t % n) + n) % n;
                      const i = min(n - 1, floor(t)),
                        u = t - i,
                        [a, b, c, d] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
                      return [0, 1, 2].map(
                        j =>
                          b[j] +
                          u *
                            ((c[j] - a[j]) / 2 +
                              u *
                                (a[j] -
                                  2.5 * b[j] +
                                  2 * c[j] -
                                  d[j] / 2 +
                                  u * (1.5 * (b[j] - c[j]) + (d[j] - a[j]) / 2))),
                      );
                    },
                  };
                }),
                { cell: k.cell, depth: true },
              );
              if (z.crossings.length == k.crossings.length && z.strands.length == k.strands.length) k = z;
            }
          }
          return [k, t];
        });
        const st = { ...look.st, w: min(0.62, (look.st.w * q.p.size) / 100), b: look.st.b * 1.1 },
          P = K.plan(knot, knot.cell || 40, st),
          b = P.box,
          w = b[2] - b[0],
          h = b[3] - b[1];
        if (!R.page) {
          const Q = LD.circles(R, [0, 0.3, 0.24, 0.2, 0.16, 0.13, 0.1][q.p.n]),
            rr =
              max(
                ...knot.strands.flatMap(z => z.pts.map(p => hypot(p[0] - (b[0] + b[2]) / 2, p[1] - (b[1] + b[3]) / 2))),
              ) +
              (b[2] - b[0]) * 0.04;
          return {
            ...plain(
              [
                {
                  plan: P,
                  at: Q.map(([x, y, d]) => [
                    x - (((b[0] + b[2]) / 2) * d) / rr,
                    y - (((b[1] + b[3]) / 2) * d) / rr,
                    d / rr,
                  ]),
                },
              ],
              {
                facts: [
                  ['Made from', name],
                  ['Crossings', String(knot.crossings.length)],
                  ['Knots', String(Q.length)],
                ],
              },
            ),
            clip: false,
          };
        }
        const z = R.box,
          n = q.p.n,
          S = (z[2] - z[0]) / n,
          s = min(S / w, S / h) * (n > 1 || !R.page ? 0.92 : 0.9),
          m = N.mids(R),
          at = [],
          V = min(S * 0.96, h * s * 1.25),
          rows = ceil((z[3] - z[1]) / V / 2 + 0.5);
        if (n == 1) at.push([m[0] - ((b[0] + b[2]) / 2) * s, m[1] - ((b[1] + b[3]) / 2) * s, s]);
        else
          for (let j = -rows; j <= rows; j++)
            for (let i = 0; i < n + (abs(j) % 2 ? 1 : 0); i++)
              at.push([
                z[0] + S * (i + (abs(j) % 2 ? 0 : 0.5)) - ((b[0] + b[2]) / 2) * s,
                m[1] + j * V - ((b[1] + b[3]) / 2) * s,
                s,
              ]);
        return plain([{ plan: P, at }], {
          facts: [
            ['Made from', name],
            ['Crossings', String(knot.crossings.length)],
            ['Closed strands', String(knot.strands.length)],
          ],
        });
      },
      how: q =>
        ({
          torus: [
            'Wind a cord round a ring: so many times along it, so many times through its middle. If the two numbers share no factor, it is one closed cord.',
          ],
          liss: [
            'A point swings left and right, up and down, and towards you, each at its own speed. When the speeds share no factor the path closes into a knot.',
          ],
          frac: [
            'Every fraction gives one knot made of two strings that are twisted in turn, and every such knot comes from a fraction.',
          ],
          pret: ['Twist pairs of strings in three columns, side by side, and join the tops and the bottoms. An even column closes a loop of its own.'],
          plait: ['Plait a few strings, over and under in turn, and join the ends round the middle. The shuffle of the strings tells how many closed cords there are.'],
          cheb: [
            'The point runs along three polynomials instead of three swings. The number of crossings follows from the first two.',
          ],
        })[q.k],
    },
    {
      id: 'panel',
      name: 'Panels',
      born: 'A page divided by rules, again and again',
      kinds: [
        ['17', 'Frames'],
        ['1', 'Rooms'],
        ['11', 'Carpet'],
        ['6', 'Corners'],
        ['10', 'Door'],
      ],
      knobs: [
        num('rows', 'Rows', 5, 23, 2, 13),
        num('depth', 'Rounds', 1, 6, 1, 4),
        num('wide', 'Width', 5, 23, 2, 13),
      ],
      more: [],
      ribbon: true,
      dice: true,
      lesson: 'Grammar',
      gen(q, R, look) {
        if (!R.page) {
          const D = G.depth(R),
            z = D / max(1, q.p.depth),
            m = N.mids(R),
            cs = clamp(roomy(R) / max(1, q.p.rows / 5.2), 7, 60),
            seeds = N.seeds ? LD.circles(R, 0.3, 4 + q.p.depth * 3) : [],
            room = p => {
              let b = -1,
                e = 1e9;
              seeds.forEach((s, i) => {
                const d = hypot(p[0] - s[0], p[1] - s[1]) - s[2];
                if (d < e) {
                  e = d;
                  b = i;
                }
              });
              return b;
            },
            ring = p => floor(R.d(...p) / max(z, cs * 0.9)),
            wedge = p => floor((atan2(p[1] - m[1], p[0] - m[0]) + PI) / (TAU / (2 * q.p.depth + 2))),
            F = {
              17: (a, b) => ring(a) != ring(b),
              1: (a, b) => room(a) != room(b),
              11: (a, b) => ring(a) != ring(b) || room(a) != room(b),
              6: (a, b) => wedge(a) != wedge(b),
              10: (a, b) => abs(a[0] - m[0]) < z != abs(b[0] - m[0]) < z || ring(a) != ring(b),
            }[q.k];
          return grownKnot(R, look, { size: cs, kind: 'sq', seed: q.seed, fence: F });
        }
        const seed = +q.k + 97 * (q.seed - 1),
          g = C.grammar({
            rows: q.p.rows,
            cols: q.p.wide,
            depth: q.p.depth,
            seed,
            rules: ['frame', 'split', 'knot', 'cross'],
            cell: 40,
            frame: true,
          }),
          knot = K.weave({ cell: 40, objects: [g.object], walls: g.steps.flatMap(s => s.walls) }),
          P = K.plan(knot, 40, look.st),
          b = P.box,
          z = R.box,
          w = z[2] - z[0],
          h = z[3] - z[1],
          f = R.page ? min : max,
          s = f(w / (b[2] - b[0]), h / (b[3] - b[1])) * (R.page ? 0.95 : 1.02),
          m = N.mids(R);
        return plain([{ plan: P, at: [[m[0] - ((b[0] + b[2]) / 2) * s, m[1] - ((b[1] + b[3]) / 2) * s, s]] }], {
          rule: g.steps.flatMap(t =>
            t.walls.map(v => ({
              L: [v.a, v.b].map(p => [m[0] + (p[0] - (b[0] + b[2]) / 2) * s, m[1] + (p[1] - (b[1] + b[3]) / 2) * s]),
            })),
          ),
          facts: [
            ['Rules used', g.steps.map(t => t.text).join(', then ')],
            ['Strands', String(knot.strands.length)],
          ],
        });
      },
      how: () => [
        'Begin with an empty panel. A rule draws a frame, splits it, or sets a cross in it. Each new panel is treated the same way.',
        'Every rule places walls between the crossings, on both sides alike, so that the panel stays even.',
      ],
    },
    {
      id: 'grid',
      name: 'Stitches',
      born: 'Small pictures on squared paper',
      kinds: M.LIST.map(l => [l[0], l[1]]),
      knobs: [
        num('size', 'Size', 4, 22, 0.5, 9),
        num('gap', 'Air between', 0, 14, 1, 4),
        num('shift', 'Shift every row', 0, 1, 0.05, 0.5),
      ],
      more: [
        pick(
          'draw',
          'One stitch',
          [
            ['sq', 'Square'],
            ['x', 'Cross'],
            ['dot', 'Dot'],
          ],
          'sq',
        ),
      ],
      gen(q, R) {
        const m = M.read(q.k),
          p = q.p,
          s = p.size,
          w = m.net ? m.w : m.w + p.gap,
          h = m.net ? m.h : m.h + p.gap,
          items = [],
          sh = m.net ? 0 : round(p.shift * w),
          at = [];
        for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.at(x, y)) at.push([x, y]);
        if (p.draw == 'sq')
          for (let y = 0; y < m.h; y++)
            for (let x = 0; x < m.w;) {
              if (!m.at(x, y)) {
                x++;
                continue;
              }
              let e = x;
              while (e < m.w && m.at(e, y)) e++;
              items.push({
                P: [
                  [
                    [x * s, y * s],
                    [e * s, y * s],
                    [e * s, (y + 1) * s],
                    [x * s, (y + 1) * s],
                  ],
                ],
                c: 1,
              });
              x = e;
            }
        else
          for (const [x, y] of at)
            if (p.draw == 'x') {
              const d = s * 0.16;
              items.push(
                {
                  L: [
                    [x * s + d, y * s + d],
                    [(x + 1) * s - d, (y + 1) * s - d],
                  ],
                  w: s * 0.24,
                  c: 1,
                },
                {
                  L: [
                    [(x + 1) * s - d, y * s + d],
                    [x * s + d, (y + 1) * s - d],
                  ],
                  w: s * 0.24,
                  c: 1,
                },
              );
            } else items.push({ P: [N.arc((x + 0.5) * s, (y + 0.5) * s, s * 0.43, 0, TAU, 14).slice(0, -1)], c: 1 });
        const a = [w * s, 0],
          b = [sh * s, h * s],
          tones = m.net ? 1 : 3;
        return plain([{ a, b, items, tight: p.draw == 'sq', tones }], {
          rule: [{ net: [a, b] }],
          facts: [['Squares', `${m.w} by ${m.h}`]],
          squares: s,
          ...(items.forEach(i => {
            if (!m.net) i.g = 'm';
          }),
          {}),
        });
      },
      how: q => [
        'A picture on squared paper, repeated along the rows. Each square can be one stitch, one tile or one crossing of two threads.',
        'Shift every row by half a step and the rows lock together like bricks.',
      ],
    },
    {
      id: 'mine',
      name: 'Your picture',
      born: 'Any photo or drawing, made again as a pattern',
      photo: true,
      tinted: true,
      dice: true,
      kinds: [
        ['dots', 'Dots', 'a'],
        ['strokes', 'Brush strokes', 'a'],
        ['glass', 'Stained glass', 'a'],
        ['mosaic', 'Mosaic', 'a'],
        ['lines', 'Waving lines', 'a'],
        ['spiral', 'One spiral', 'a'],
        ['line', 'One line', 'a'],
        ['squares', 'Stitches', 'a'],
        ['strips', 'Woven strips', 'a'],
        ['p6m', 'Kaleidoscope', 'b'],
        ['p4m', 'Square flower', 'b'],
        ['pmm', 'Mirrors', 'b'],
        ['p4', 'Pinwheel', 'b'],
        ['p3', 'Three-way', 'b'],
        ['pg', 'Footsteps', 'b'],
        ['p1', 'Side by side', 'b'],
        ['found', 'Its own repeat', 'b'],
      ],
      knobs: [
        num('size', 'Size', 3, 40, 0.5, 11),
        num('w', 'Weight', 0, 1, 0.01, 0.5),
        num('zoom', 'Closer', 1, 6, 0.05, 1),
      ],
      alt: {
        dots: ['angle', 'Turn', 0, 90, 1, 15, '°'],
        lines: ['wave', 'Waves', 0, 1, 0.01, 0.5],
        strips: ['angle', 'Turn', 0, 90, 1, 0, '°'],
        strokes: ['wave', 'Length', 0, 1, 0.01, 0.5],
        squares: ['n', 'Colours', 2, 24, 1, 8],
      },
      range: {
        ...Object.fromEntries(
          ['p6m', 'p4m', 'pmm', 'p4', 'p3', 'pg', 'p1'].map(k => [
            k,
            [
              num('size', 'Size', 60, 420, 1, 230),
              num('turn', 'Turn', 0, 90, 1, 0, '°'),
              num('zoom', 'Closer', 1, 6, 0.05, 1.3),
            ],
          ]),
        ),
        found: [
          num('size', 'Size', 40, 300, 1, 120),
          num('turn', 'Turn', 0, 90, 1, 0, '°'),
          num('few', 'Colours', 2, 6, 1, 4),
        ],
        glass: [
          num('size', 'Size', 14, 90, 1, 36),
          num('w', 'Lead', 0, 1, 0.01, 0.3),
          num('zoom', 'Closer', 1, 6, 0.05, 1),
        ],
      },
      more: [
        ck('own', "The picture's own colours", true),
        pick(
          'draw',
          'One stitch',
          [
            ['sq', 'Square'],
            ['x', 'Cross'],
            ['dot', 'Dot'],
          ],
          'sq',
        ),
        num('x', 'Across', -1, 1, 0.01, 0),
        num('y', 'Up and down', -1, 1, 0.01, 0),
      ],
      gen(q, R, look) {
        const p = q.p,
          pic = album.get(q.img);
        if (q.k == 'found') {
          const u = q.unit;
          if (!u) return plain([], { facts: [['Repeat', 'none in this picture']] });
          const s = p.size,
            a = [u.a[0] * s, u.a[1] * s],
            b = [u.b[0] * s, u.b[1] * s],
            FI = need('./finder.js', 'Finder');
          return plain([{ a, b, items: FI.draw(u, s, p.few), tight: true, turn: p.turn }], {
            own: p.own ? FI.inks(u, p.few).cols : null,
            whole: true,
            rule: [{ net: [a, b], turn: p.turn }],
            facts: [
              ['Symmetry', u.group || 'not sure'],
              ['Fit', round(100 * u.fit) + '%'],
            ],
          });
        }
        if (!pic) return plain([], { waiting: true });
        const P = pic.read;
        if (W.byName[q.k]) {
          const D = once(['dom', q.k].join(), () => PH.domain(q.k, 100)),
            k = p.size / 100,
            Z = { P: D.P.map(v => [v[0] * k, v[1] * k]) },
            V = PH.crop(P, Z, p),
            a = D.a.map(v => v * k),
            b = D.b.map(v => v * k),
            M = D.moves.map(m => [m[0], m[1], m[2], m[3], m[4] * k, m[5] * k]),
            rings = M.map(m => Z.P.map(v => W.move(m, v))),
            s = W.signs(q.k, p.size);
          return plain(
            [
              {
                a,
                b,
                turn: p.turn,
                box: G.boxOf(rings),
                stamp: {
                  pic,
                  key: [q.img, q.k, p.size, p.zoom, p.x, p.y].join(),
                  draw(c) {
                    const f = pic.canvas.width / P.w,
                      z = 1 / V.k;
                    for (const m of M) {
                      c.save();
                      c.transform(m[0], m[2], m[1], m[3], m[4], m[5]);
                      c.beginPath();
                      trail(c, puffed(Z.P, 0.7), true);
                      c.clip();
                      c.translate(V.mx, V.my);
                      c.scale(z / f, z / f);
                      c.drawImage(pic.canvas, -V.cx * f, -V.cy * f);
                      c.restore();
                    }
                  },
                  svg(id) {
                    const z = 1 / V.k;
                    return {
                      defs: `<image id="${id}i" width="${P.w}" height="${P.h}" preserveAspectRatio="none" href="${pic.url}"/><clipPath id="${id}k"><path d="${dOf(puffed(Z.P, 0.7), true)}"/></clipPath>`,
                      body: M.map(
                        m =>
                          `<g transform="matrix(${[m[0], m[2], m[1], m[3], m[4], m[5]].map(v => v.toFixed(4)).join(' ')})"><g clip-path="url(#${id}k)"><use href="#${id}i" transform="translate(${V.mx.toFixed(3)} ${V.my.toFixed(3)})scale(${z.toFixed(5)})translate(${(-V.cx).toFixed(3)} ${(-V.cy).toFixed(3)})"/></g></g>`,
                      ).join(''),
                    };
                  },
                },
              },
            ],
            {
              rule: [{ signs: s, turn: p.turn }],
              whole: true,
              own: PH.colours(P, 7).hex,
              frame: [
                [V.cx - V.hw, V.cy - V.hh, V.cx + V.hw, V.cy + V.hh],
                Z.P.map(v => [V.cx + (v[0] - V.mx) * V.k, V.cy + (v[1] - V.my) * V.k]),
              ],
              facts: [
                ['Name', q.k],
                ['Copies in one cell', String(M.length)],
              ],
            },
          );
        }
        const r = PH.remake(q.k, P, R, {
            ...p,
            n: q.k == 'squares' ? p.n : 24,
            pal: palette(look),
            seed: q.seed,
            quick: look.quick,
          }),
          V = PH.view(P, R, p);
        return plain([{ items: r.items, tight: r.tight, one: r.one, order: q.k == 'squares' }], {
          own: r.own,
          squares: r.grid && r.grid.s,
          frame: [[V.cx - V.hw, V.cy - V.hh, V.cx + V.hw, V.cy + V.hh]],
          facts: [[r.what[0], String(r.what[1])]],
        });
      },
      how: q =>
        ({
          dots: [
            'A net of dots. Each one grows with the ink that its place in the picture needs, as in a printed newspaper.',
          ],
          strokes: [
            'A broad brush goes over the picture first, then a finer one, then the finest where there is much to see. Every stroke follows the edges that it finds.',
          ],
          glass: [
            'Seeds lie over the picture. Each one gathers the points that are near and have almost its colour, so the lead falls on the edges.',
          ],
          mosaic: [
            'Square tiles turn until they run along the edges of the picture, and push one another until they lie evenly.',
          ],
          lines: [
            'Lines at an even distance. Each one swells where the picture is strong and thins where it is quiet.',
          ],
          spiral: ['One spiral, from the middle to the rim. Only its width draws the picture.'],
          line: [
            'Drop thousands of dots, closer together where there is more to show. Then find a short walk through all of them that never crosses itself.',
          ],
          squares: ['The picture on squared paper, with few colours. It can go straight to a stitch chart.'],
          strips: ['Two sets of strips, over and under. Every crossing takes the colour of its place.'],
          found: q.unit
            ? [
                'The picture was slid over itself. It matched best after two short steps, and those two steps span one cell.',
                q.unit.group
                  ? `Then each cell was turned and mirrored to see what stays the same. The nearest of the 17 symmetries is ${q.unit.group}.`
                  : 'No turn or mirror fits well enough to name its symmetry.',
              ]
            : ['This works for a cloth, a tile or a wallpaper that repeats by itself.'],
        })[q.k] || [
          `One piece is cut out of the picture and copied in the way called ${q.k}. ${W.byName[q.k][3]}.`,
          'Drag the frame in the small picture to choose another piece.',
        ],
    },
    {
      id: 'lock',
      name: 'Interlocking',
      born: 'Animals and shapes that fit without a gap',
      dice: true,
      tinted: false,
      kinds: [
        ...FG.map(f => [f.id, f.name]),
        ['own', 'Your own'],
        ['net3', 'Plain, three-way'],
        ['net4', 'Plain, squares'],
      ],
      knobs: [
        num('size', 'Size', 40, 240, 1, 110),
        num('bend', 'How far', 0, 1, 0.01, 1),
        num('way', 'Way to fit', 1, 6, 1, 1),
      ],
      more: [
        num('turn', 'Turn', 0, 180, 1, 0, '°'),
        num('gap', 'Line between', 0, 1, 0.01, 0.3),
        ck('morph', 'Change across the page', false),
        ck('inside', 'Draw what is inside', true),
      ],
      tile(q) {
        const F = q.k == 'own' ? q.fig : FG.find(f => f.id == q.k);
        let t = F
          ? TL.tileOf(F, q.p.way - 1)
          : {
              T: once('net' + q.k, () => {
                const T = TL.plain(q.k == 'net4' ? 'four' : 'three', -1);
                return scaled(T);
              }),
              inn: [],
            };
        if (q.edge && q.edge.id == t.T.id && q.edge.E.length == t.T.E.length) {
          const T = {
              ...t.T,
              E: q.edge.E.map(L => Array.from({ length: L.length / 2 }, (_, i) => [L[2 * i], L[2 * i + 1]])),
            },
            f = t.inn.length ? TL.warp(TL.outline(t.T), TL.outline(T)) : null;
          t = { ...t, T, inn: t.inn.map(i => ({ ...i, P: i.P.map(f) })) };
        }
        if (q.ink) t = { ...t, inn: [...t.inn, ...q.ink.map(s => ({ w: s.w, c: s.c, P: s.pts, z: 0 }))] };
        return { ...t, F };
      },
      gen(q, R) {
        const p = q.p,
          t = this.tile(q),
          C = TL.coloured(t.T),
          S = TL.straight(t.T),
          s = p.size,
          full = TL.outline(t.T),
          flat = TL.outline(S),
          P =
            p.bend == 1
              ? full
              : full.map((v, i) => [
                  flat[i][0] + p.bend * (v[0] - flat[i][0]),
                  flat[i][1] + p.bend * (v[1] - flat[i][1]),
                ]),
          at = (m, i, j) => v => {
            const u = C.ap(m, v);
            return [(u[0] + i * C.a[0] + j * C.b[0]) * s, (u[1] + i * C.a[1] + j * C.b[1]) * s];
          },
          w = p.gap * s * 0.055,
          fill = [],
          line = [],
          inn = [],
          tall = t.inn.length && p.bend < 1 ? TL.warp(full, P) : null,
          D = p.inside && p.bend > 0.3 ? (tall ? t.inn.map(i => ({ ...i, P: i.P.map(tall) })) : t.inn) : [],
          g = (p.turn * PI) / 180,
          pic = t.F && t.F.img ? album.get(t.F.img) : null,
          m0 = N.mids(R),
          facts = [
            ['Tied by', TL.kindOf(t.T.id, t.T.s).name.toLowerCase()],
            ['Symmetry', C.name || TL.group(t.T).name],
            ['Colours needed', String(C.k)],
          ];
        const near = [],
          r = N.reach(R) / s + 1.4,
          La = hypot(...C.a),
          Lb = hypot(...C.b),
          De = abs(C.a[0] * C.b[1] - C.a[1] * C.b[0]),
          ni = ceil((r * Lb) / De) + 1,
          nj = ceil((r * La) / De) + 1;
        if (ni * nj * C.moves.length < 9000)
          for (let i = -ni; i <= ni; i++)
            for (let j = -nj; j <= nj; j++)
              C.moves.forEach((m, n) => {
                const f = at(m, i, j),
                  c = f([0, 0]);
                if (hypot(...c) < r * s) near.push([m, i, j, n, c]);
              });
        const turned = v => [m0[0] + v[0] * cos(g) - v[1] * sin(g), m0[1] + v[0] * sin(g) + v[1] * cos(g)],
          rule = near.slice(0, 900).map(([m, i, j]) => ({ L: S.E.map(L => turned(at(m, i, j)(L[0]))), closed: true }));
        let gn = 0;
        const part = (f, c, Q, inside, a, o) => {
          const g = 't' + gn++;
          fill.push({ P: [Q], c: c + 1, o, g });
          if (w > 0.1) line.push({ L: Q, closed: true, w, c: 0, o, g });
          for (const d of inside) {
            const L = d.P.map(f);
            if (d.w) inn.push({ L, w: d.w * s, c: d.c || 0, closed: !!d.z, o, a, g });
            else inn.push({ P: [L], c: d.c || 0, o, a, g });
          }
        };
        if (p.morph) {
          const wide = R.box[2] - R.box[0];
          for (const [m, i, j, n, c] of near) {
            const f = v => turned(at(m, i, j)(v)),
              grow = x => clamp(((x - m0[0]) / wide) * 1.5 + 0.42, 0, 1) * p.bend,
              Q = full.map((v, k) => {
                const a = f(flat[k]),
                  b = f(v),
                  z = grow(a[0]);
                return [a[0] + z * (b[0] - a[0]), a[1] + z * (b[1] - a[1])];
              }),
              M = f([0, 0]),
              z = grow(M[0]);
            let ins = [];
            if (p.inside && z > 0.55 && t.inn.length) {
              const h = TL.warp(full, Q);
              ins = t.inn.map(d => ({ ...d, P: d.P.map(h) }));
            }
            part(
              v => v,
              C.of(n, i, j),
              Q,
              ins,
              min(1, round((z - 0.5) * 40) / 10) >= 1 ? 0 : max(0.1, min(1, round((z - 0.5) * 40) / 10)),
              clamp((M[0] - m0[0]) / wide + 0.5, 0, 1),
            );
          }
          return plain([{ items: [...fill, ...line, ...inn], tight: true }], { rule, facts });
        }
        const a = C.a.map(v => v * C.k * s),
          b = C.b.map(v => v * C.k * s);
        for (let i = 0; i < C.k; i++)
          for (let j = 0; j < C.k; j++)
            C.moves.forEach((m, n) => {
              const f = at(m, i, j);
              part(f, C.of(n, i, j), P.map(f), D, 0, 0);
            });
        const L = { a, b, items: [...fill, ...line, ...inn], tight: true, turn: p.turn };
        if (pic) {
          const cell = [];
          for (let i = 0; i < C.k; i++)
            for (let j = 0; j < C.k; j++) C.moves.forEach((m, n) => cell.push([m, i, j, C.of(n, i, j)]));
          L.items = [];
          Object.assign(L, {
            box: G.boxOf(fill.flatMap(i => i.P)),
            stamp: {
              pic,
              key: [t.F.img, s, p.bend, p.way, JSON.stringify(q.edge || 0).length, p.gap].join(),
              draw(c, pal) {
                const im = this.im || (this.im = skinOf(t, pic, P));
                for (const [m, i, j, col] of cell) {
                  const o = at(m, i, j)([0, 0]),
                    Q = P.map(at(m, i, j));
                  c.save();
                  c.beginPath();
                  trail(c, puffed(Q, 0.5), true);
                  c.clip();
                  c.save();
                  c.transform(m[0] * s, m[1] * s, (m[2] ? 1 : -1) * m[1] * s, (m[2] ? -1 : 1) * m[0] * s, ...o);
                  c.drawImage(im.c, im.x, im.y, im.w, im.h);
                  c.restore();
                  if (col) {
                    c.globalAlpha = 0.28;
                    c.fillStyle = colAt(pal, col);
                    c.fill(poly2(puffed(Q, 1)));
                    c.globalAlpha = 1;
                  }
                  c.restore();
                }
                for (const [m, i, j] of cell) {
                  const f = at(m, i, j);
                  if (w > 0.1) {
                    c.beginPath();
                    trail(c, P.map(f), true);
                    c.strokeStyle = pal[0];
                    c.lineWidth = w;
                    c.lineJoin = 'round';
                    c.stroke();
                  }
                }
              },
              svg(id, pal) {
                const im = this.im || (this.im = skinOf(t, pic, P));
                return {
                  defs: `<image id="${id}i" x="${im.x.toFixed(4)}" y="${im.y.toFixed(4)}" width="${im.w.toFixed(4)}" height="${im.h.toFixed(4)}" preserveAspectRatio="none" href="${im.c.toDataURL('image/png')}"/>`,
                  body: cell
                    .map(([m, i, j, col], n) => {
                      const o = at(m, i, j)([0, 0]),
                        d = dOf(P.map(at(m, i, j)), true);
                      return `<use href="#${id}i" transform="matrix(${[m[0] * s, m[1] * s, (m[2] ? 1 : -1) * m[1] * s, (m[2] ? -1 : 1) * m[0] * s, ...o].map(v => v.toFixed(4)).join(' ')})"/><path d="${d}" fill="${col ? colAt(pal, col) : 'none'}" fill-opacity=".28" stroke="${w > 0.1 ? pal[0] : 'none'}" stroke-width="${w.toFixed(2)}" stroke-linejoin="round"/>`;
                    })
                    .join(''),
                };
              },
            },
          });
        }
        return plain([L], { rule, facts });
      },
      how: q =>
        /^net/.test(q.k)
          ? [
              'Push the edge of one tile, and its partner edge moves with it. That is the whole secret: what one side gains, another side loses.',
              'Choose Push the edge, then drag on the pattern.',
            ]
          : [
              'Begin with a plain net of tiles. Every bump on one edge has to be a dent on another, so the edges are tied in pairs: by a slide, a turn, or a slide with a mirror.',
              'Move How far to the left and the animal goes back into the net that it came from.',
              ...(q.k == 'own'
                ? [
                    'For your own shape all ten ways to tie the edges are tried, and the one that changes the shape least comes first.',
                  ]
                : []),
            ],
    },
    {
      id: 'art',
      name: 'Art styles',
      born: 'Rules borrowed from a hundred years of painting',
      dice: true,
      tinted: true,
      kinds: AR.KINDS.map(k => [k[0], k[1]]),
      knobs: [
        num('size', 'Size', 14, 90, 1, 42),
        num('w', 'Strength', 0, 1, 0.01, 0.5),
        num('order', 'Variety', 0, 1, 0.01, 0.4),
      ],
      range: Object.fromEntries(
        Object.entries(AR.KNOBS).map(([k, [w, order, ...L]]) => [
          k,
          [
            num('size', 'Size', 14, 90, 1, 42),
            num('w', w, 0, 1, 0.01, 0.5),
            num('order', order, 0, 1, 0.01, 0.4),
            ...L.map(a => (typeof a[2] == 'number' ? num(...a) : a.length == 3 ? ck(...a) : pick(...a))),
          ],
        ]),
      ),
      more: [],
      gen(q, R, look) {
        const r = AR.art(q.k, R, { ...q.p, seed: q.seed, n: palette(look).length - 1 }),
          k = AR.KINDS.find(k => k[0] == q.k);
        return plain([{ items: r.items, tight: r.tight }], {
          facts: [
            ['Movement', k[2].split(',')[0]],
            ['Time', k[2].split(',').slice(1).join(',').trim()],
          ],
        });
      },
      how: q =>
        ({
          bulge: [
            'A chessboard on a sheet of rubber, with balls pushed up from below. Nothing moves, but the eye insists that it does.',
          ],
          waves: ['Every stripe is the same wave, a little later. Where they crowd together the page seems to fold.'],
          tilt: [
            'A square in a square, each turned by the same small angle. Straight lines make a curve that nobody drew.',
          ],
          planes: [
            'Cut the page with one line, off the middle. Cut the pieces again. Fill a few of them with strong colour and leave the rest alone.',
          ],
          blocks: [
            'Quarter circles, half circles, stripes and triangles, each in its own square. Chance chooses, the grid keeps order.',
          ],
          rings: ['Circles inside circles, painted by hand in squares. Neighbouring rings never have the same colour.'],
          discs: [
            'Discs packed as closely as they go. Each ring is cut in halves or quarters, and the colours change sides.',
          ],
          floats: ['Flat shapes on empty ground, nearly all along one slanting direction, the large ones first.'],
          deco: ['Rays in half a circle, laid in rows like scales.'],
          swirl: ['A few stars bend the wind around them. Every brush stroke goes the way the wind goes.'],
          cut: ['Leaves and stars cut without a pencil, on sheets of coloured paper.'],
          splash: ['A stick dripping with paint moves over the floor. It speeds up, slows down, turns and drips.'],
        })[q.k].concat('The rule comes from the movement. The composition is new, and Surprise me makes another.'),
    },
  ];
  const ideas = node
    ? require('fs')
        .readdirSync(__dirname + '/ideas')
        .filter(f => /^[a-z].*\.js$/.test(f) && !/test/.test(f))
        .map(f => require('./ideas/' + f))
    : root.ZooIdeas || [];
  for (const i of ideas)
    if (i && i.id && !FAM.some(f => f.id == i.id))
      FAM.push(
        Object.assign(i, {
          more: [],
          kinds: [],
          knobs: [],
          how: () => [i.born],
          ...i,
          idea: true,
          album,
          zoo: { palette: l => palette(l), blend: (a, b, t) => blend(a, b, t) },
        }),
      ); // every file in ideas/ is a family of its own
  const by = Object.fromEntries(FAM.map(f => [f.id, f]));
  const start = (f, k) => {
    const F = by[f],
      p = {};
    for (const n of [...F.knobs, ...F.more, ...Object.values(F.extra || {}).flat()])
      if (!(n.k in p)) p[n.k] = n.path ? n.d.slice() : n.d;
    if (F.alt) for (const a of Object.values(F.alt)) if (!(a[0] in p)) p[a[0]] = a[5];
    k = k || (F.kinds[0] || [''])[0];
    for (const n of Object.values(F.range || {}).flat()) if (!(n.k in p)) p[n.k] = n.d;
    for (const n of [...((F.range || {})[k] || []), ...((F.extra || {})[k] || [])]) p[n.k] = n.d;
    if (F.alt && F.alt[k]) p[F.alt[k][0]] = F.alt[k][5];
    return tuned({ f, k, p, seed: 1 });
  };
  const TUNE = {
    'mine/lines': { size: 10 },
    'mine/spiral': { size: 9 },
    'mine/strokes': { size: 9 },
    'mine/mosaic': { size: 13 },
    'mine/line': { size: 7, w: 0.45, own: false },
    'mine/squares': { size: 10 },
    'mine/strips': { size: 13 },
    'art/waves': { size: 22 },
    'art/bulge': { size: 34 },
    'art/swirl': { size: 34 },
    'art/planes': { size: 60 },
    'art/tilt': { size: 34, w: 0.45, order: 0.3 },
    'art/cut': { size: 48 },
    'art/blocks': { size: 50 },
    'lock/net3': { size: 100 },
    'classic/plaid': { size: 150 },
    'classic/hemp': { size: 90 },
    'classic/waves': { size: 84 },
    'classic/quatre': { size: 96 },
    'classic/yam': { size: 104 },
    'classic/drops': { size: 60 },
    'classic/cubes': { size: 70 },
    'classic/basket': { size: 110 },
    'classic/bone': { size: 90 },
    'classic/starx': { size: 90 },
    'quasi/arcs': { size: 46, w: 0.3 },
    'quasi/slants': { size: 24, w: 0.35 },
    'quasi/halves': { size: 50 },
    'quasi/many': { size: 40 },
    'quasi/penrose': { w: 0.12 },
    'quasi/folds': { w: 0.1 },
    'nature/spots': { size: 44 },
    'nature/stripes': { size: 42 },
    'nature/maze': { size: 30 },
    'nature/hills': { size: 50, w: 0.2, even: 0.2 },
    'nature/wood': { size: 60, w: 0.22, even: 0.8 },
    'nature/ripples': { size: 74 },
    'nature/cracks': { size: 62, w: 0.25 },
    'grow/veins': { size: 24, leaf: 0 },
    'grow/sun': { size: 36, angle: 137.5, w: 0.6 },
    'grow/petals': { size: 52, angle: 137.5, w: 0.9 },
    'grow/tree': { size: 30, angle: 24, w: 0.5 },
    'line/spiral': { fine: 4, w: 0.55 },
    'line/maze': { fine: 5, w: 0.5 },
    'line/dragon': { fine: 5, w: 0.5, soft: 0.3 },
    'line/koch': { fine: 4, w: 0.3, soft: 0 },
    'number/liss': { a: 3, b: 4 },
    'number/frac': { a: 3, b: 7, n: 2, size: 170 },
    'number/cheb': { a: 4, b: 7 },
    'number/pret': { a: 3, b: 7 },
    'number/plait': { a: 3, b: 4 },
    'panel/1': { rows: 9, wide: 9, depth: 3 },
    'panel/6': { rows: 9, wide: 9, depth: 2 },
  };
  function tuned(q) {
    Object.assign(q.p, TUNE[q.f + '/' + q.k] || {});
    return q;
  }
  const allOf = F => [
      ...F.knobs,
      ...F.more,
      ...Object.values(F.alt || {}).map(a => num(...a)),
      ...Object.values(F.range || {}).flat(),
      ...Object.values(F.extra || {}).flat(),
    ],
    knobsOf = q => {
      const F = by[q.f],
        a = F.alt && F.alt[q.k];
      const L = F.range && F.range[q.k] ? F.range[q.k] : a ? [...F.knobs.slice(0, 2), num(...a)] : F.knobs;
      return [...L, ...((F.extra || {})[q.k] || []), ...F.more.filter(n => n.shown)].filter(n => !n.when || n.when(q));
    };
  function clean(q) {
    // a part from a file or an older visit
    if (!q || typeof q.f != 'string' || !Object.prototype.hasOwnProperty.call(by, q.f)) return null;
    if (q.f == 'mine' && q.unit && !q.k) q = { ...q, k: 'found', p: { ...q.p, few: q.p && q.p.w } };
    const F = by[q.f],
      k = F.kinds.some(z => z[0] == q.k) ? q.k : (F.kinds[0] || [''])[0],
      z = start(q.f, k),
      all = allOf(F),
      src = q.p || {};
    for (const n of all) {
      const v = src[n.k];
      if ('was' in n) z.p[n.k] = n.was; // older than this setting: it keeps what it had
      if (n.path) {
        const L = Array.isArray(v)
          ? v
              .slice(0, 40)
              .map(x => (F.cleanStage ? F.cleanStage(x) : n.path.some(o => o[0] === x) ? x : null))
              .filter(Boolean)
              .slice(0, n.most)
          : [];
        if (L.length) z.p[n.k] = L;
      } else if (n.text) {
        if (typeof v == 'string' && v.trim()) z.p[n.k] = [...v].slice(0, n.text).join('');
      } else if (n.ck) {
        if (typeof v == 'boolean') z.p[n.k] = v;
      } else if (n.list) {
        if (n.list.some(l => l[0] === v)) z.p[n.k] = v;
      } else if (typeof v == 'number' && Number.isFinite(v))
        z.p[n.k] = clamp(
          v,
          min(...all.filter(m => m.k == n.k).map(m => m.a)),
          max(...all.filter(m => m.k == n.k).map(m => m.b)),
        );
    }
    if (q.f == 'line') z.p.fine = round(z.p.fine); // index into the spacing tables
    z.seed = clamp(round(+q.seed || 1), 1, 1e6);
    const fx = BD.clean(q.fx);
    if (fx) z.fx = fx;
    if (F.cleanStroke) {
      if (Array.isArray(q.ink)) z.ink = q.ink.slice(-F.MOST).map(s => F.cleanStroke(s)).filter(Boolean);
    } else if (Array.isArray(q.ink))
      z.ink = q.ink
        .slice(0, 40)
        .filter(s => s && Array.isArray(s.pts))
        .map(s => ({
          c: clamp(round(s.c == null ? 1 : +s.c || 0), q.f == 'lock' ? 0 : 1, 6),
          w: q.f == 'lock' ? clamp(+s.w || 0.03, 0.002, 0.4) : clamp(+s.w || 8, 1, 60),
          pts: s.pts
            .slice(0, 200)
            .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
            .map(p => (q.f == 'lock' ? [+p[0].toFixed(3), +p[1].toFixed(3)] : [+p[0].toFixed(1), +p[1].toFixed(1)])),
        }))
        .filter(s => s.pts.length);
    if (F.cutting && q.cuts && Array.isArray(q.cuts.at)) {
      const at = q.cuts.at
        .slice(0, 400)
        .filter(c => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && [0, 1, 2].includes(c[2]))
        .map(c => [+c[0].toFixed(1), +c[1].toFixed(1), c[2]]);
      if (at.length) z.cuts = { of: String(q.cuts.of).slice(0, 60), on: String(q.cuts.on).slice(0, 20), at };
    }
    const id = v => typeof v == 'string' && /^[a-z0-9]{1,24}$/.test(v);
    if (id(q.img)) z.img = q.img;
    if (q.f === 'stereo' && id(q.texture)) z.texture = q.texture;
    if (q.f === 'stereo' && id(q.mesh)) z.mesh = q.mesh;
    if (id(q.tint)) z.tint = q.tint;
    if (q.fig) {
      z.fig = TL.cleanFigure(q.fig);
      if (!z.fig) delete z.fig;
    }
    if (q.f == 'lock' && z.k == 'own' && !z.fig) z.k = 'fish';
    if (
      q.edge &&
      typeof q.edge.id == 'string' &&
      Array.isArray(q.edge.E) &&
      q.edge.E.length < 8 &&
      q.edge.E.every(
        L => Array.isArray(L) && L.length == 2 * (TL.EDGE + 1) && L.every(v => Number.isFinite(v) && abs(v) < 9),
      )
    )
      z.edge = { id: q.edge.id, E: q.edge.E };
    if (q.unit && F.photo) {
      const FI = node ? require('./finder.js') : root.Finder;
      z.unit = FI ? FI.clean(q.unit) : null;
    }
    return z;
  }
  const SUIT = {
      wall: 1.05,
      classic: 0.8,
      star: 0.42,
      quasi: 0.4,
      lock: 0.95,
      art: 0.5,
      grid: 0,
      nature: 0.5,
      grow: 0.62,
      mine: 0,
    },
    LEADS = [
      ['fit', 'Keep figures whole'],
      ['follow', 'Run along the edge'],
      ['rise', 'Push up from below'],
      ['cut', 'Just cut it out'],
    ];
  const leadsOf = q => {
      const F = by[q.f];
      if (
        !F ||
        (F.idea && !F.leads) ||
        /^(knot|braid|border|number|panel)$/.test(q.f) ||
        (q.f == 'line' && /spiral|maze/.test(q.k)) ||
        q.f == 'nature' ||
        q.f == 'grow'
      )
        return [];
      if (F.idea) return typeof F.leads == 'function' ? F.leads(q) : F.leads;
      if (q.f == 'star') return ['turn', 'cut'];
      if (q.f == 'mine') return Repeats_(q.k) ? [] : ['fit', 'cut'];
      if (/^(art|quasi|line)$/.test(q.f)) return ['fit', 'rise', 'cut'];
      return ['fit', 'follow', 'rise', 'cut'];
    },
    Repeats_ = k => !!W.byName[k],
    USUAL = {
      'classic/gingham': 'rise',
      'classic/hound': 'rise',
      'classic/plaid': 'rise',
      'classic/argyle': 'rise',
      'art/bulge': 'rise',
      'art/waves': 'rise',
      'art/swirl': 'cut',
      'art/splash': 'fit',
      'mine/lines': 'cut',
      'mine/spiral': 'cut',
      'mine/strokes': 'cut',
      'mine/glass': 'cut',
      'mine/line': 'cut',
      'mine/squares': 'cut',
      'mine/strips': 'cut',
      'quasi/arcs': 'rise',
      'quasi/slants': 'cut',
    },
    FIRSTLEAD = { line: 'cut' };
  const leadOf = (q, look) => {
    const L = leadsOf(q);
    return !L.length
      ? ''
      : L.includes(look.lead)
        ? look.lead
        : USUAL[q.f + '/' + q.k] || (L.includes(FIRSTLEAD[q.f]) ? FIRSTLEAD[q.f] : L[0]);
  };
  function suited(q, R) {
    const f = SUIT[q.f];
    if (R.page || f == null) return q;
    const T = G.girth(R),
      z = { ...q, p: { ...q.p } };
    if (q.f == 'grid') {
      const m = M.read(q.k),
        w = max(m.w, m.h) + (m.net ? 0 : 1),
        d = start(q.f, q.k).p.size;
      z.p.size = clamp(min(q.p.size, (((T * (m.net ? 1.2 : 0.92)) / w) * q.p.size) / d), 1.2, 40);
      if (!m.net) z.p.gap = min(q.p.gap, 2);
      return z;
    }
    if (!f || q.p.size == null) return z;
    const d = start(q.f, q.k).p.size;
    z.p.size = max(q.f == 'lock' ? 14 : 5, min(q.p.size, (T * f * q.p.size) / d));
    return z;
  }
  function led(q, r, R, look) {
    // the shape has its say
    const how = leadOf(q, look);
    if (R.page || !how || how == 'cut' || how == 'turn' || !r.layers.length || r.layers.some(l => l.plan || l.stamp))
      return r;
    if (how == 'rise') {
      const b = R.box,
        m = 34,
        P = G.page((b[2] - b[0]) / 2 + m, (b[3] - b[1]) / 2 + m),
        c = N.mids(R);
      const F = by[q.f],
        z = { d: (x, y) => R.d(x + c[0], y + c[1]) },
        r2 = F.gen(q, P, look),
        L = r2.layers.map(l => {
          const I = l.a ? spread(l, P, 26000) : l.items;
          return I ? { items: LD.rise(I, Object.assign(Object.create(R), z)), tight: l.tight, one: l.one } : l;
        });
      L.forEach(l => {
        l.items = l.items.map(i => LD.bend(i, p => [p[0] + c[0], p[1] + c[1]]));
      });
      // A solo Rise uses a second, larger background. In a mix the other
      // pattern owns that space. Keep the raised geometry and its inner inks.
      const raised = L.filter(l => l.items).map(l => ({
        ...l,
        items: l.items.map(i => ({ ...i, c: i.c > 0 ? i.c + 1 : i.c })),
        runs: null,
      }));
      if (look.mixed) return { ...r2, layers: raised, R, clip: true, risen: true, rule: [] };
      const Q = {
        ...P,
        d: P.d,
        rings: [
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ].map(([u, v]) => [c[0] + u * ((b[2] - b[0]) / 2 + m), c[1] + v * ((b[3] - b[1]) / 2 + m)]),
        ],
        page: [1, 1],
      };
      Q.box = G.boxOf(Q.rings);
      return {
        ...r2,
        layers: [...L, ...raised.map(l => ({ ...l, within: R }))],
        R: Q,
        risen: true,
        rule: [],
      };
    }
    const L = r.layers.map(l => {
      if (!l.items.length) return l; // a wiped drawing: nothing to place, and no box to step by
      const I = how == 'follow' && l.a ? LD.follow(l, R) : LD.fit(l, R);
      return { items: I, tight: l.tight, one: l.one };
    });
    return L.some(l => l.items.length) ? { ...r, layers: L, clip: false } : r;
  }
  function hollow(P, ground) {
    // the colour moves from the ribbon to its edges
    for (const p of P.parts || [P])
      for (const s of p.strands)
        if (!s.bare) Object.assign(s, { rim: tint(s.color), color: ground, bare: true });
  }
  function make(q0, R, look) {
    let q = q0;
    const F = by[q.f];
    try {
      q = suited(q0, R);
      if (!R.page && q.fx && (q.fx.twist || q.fx.swell || q.fx.wave)) look = { ...look, lead: 'cut' }; // figures that were fitted in one by one would leave holes when they are bent
      let r = led(q, F.gen(q, R, look), R, look);
      const cut_ = r.R;
      if (!BD.idle(q.fx) && canBend(r)) r = bent(q, r, R, look);
      if (q.tint && q.f != 'mine') r = tinted(q, r, R, look);
      if (look.st?.hollow) for (const l of r.layers) if (l.plan) hollow(l.plan, look.st.hollow);
      r.R = cut_ || R;
      r.part = q0;
      return r;
    } catch (e) {
      if (node || root.atlasLoud) throw e;
      console.error(e);
      return { ...plain([]), R, part: q, error: true };
    }
  }

  const canBend = r =>
    !!r && r.layers.length > 0 && !(r.part && by[r.part.f].fx === false) && r.layers.every(l => !l.plan && !l.art && !l.stamp);
  function bent(q, r, R, look) {
    const on = r.R || R,
      layers = r.layers.map(l => {
        const I = l.a ? spread(l, on, 26000) : l.items;
        return I
          ? {
              items: BD.bend(I, on, q.fx, { inks: palette(look).length - 1, seed: q.seed }),
              tight: l.tight && !q.fx.loose,
              within: l.within,
            }
          : l;
      });
    const moved = q.fx.twist || q.fx.swell || q.fx.wave;
    return { ...r, layers, clip: true, spots: moved ? undefined : r.spots };
  }
  function spread(l, R, most) {
    // a repeat written out, figure by figure
    const L = steps(l, R),
      g = ((l.turn || 0) * PI) / 180,
      c = cos(g),
      s = sin(g),
      m = N.mids(R);
    if (L.length * l.items.length > most) return null;
    const O = [],
      far = N.reach(R) + 40;
    for (const pass of [0, 1])
      for (const [x, y, o] of L)
        for (const i of l.items) {
          if ((i.P ? 0 : 1) != pass) continue;
          const f = p => {
            const u = p[0] + x,
              v = p[1] + y;
            return [m[0] + u * c - v * s, m[1] + u * s + v * c];
          };
          const q = i.P ? { ...i, P: i.P.map(P => P.map(f)), o } : { ...i, L: i.L.map(f), o },
            z = (q.P ? q.P[0] : q.L)[0];
          delete q.m;
          delete q.l;
          if (i.g != null) q.g = i.g + '@' + round(x) + ',' + round(y); // what belongs together, copy by copy
          if (hypot(z[0] - m[0], z[1] - m[1]) < far) O.push(q);
        }
    return O;
  }
  const canTint = r =>
    !!r &&
    r.layers.length > 0 &&
    r.layers.every(l => !l.plan && !l.art && !l.stamp) &&
    r.layers.reduce((s, l) => s + l.items.length * (l.a ? 20 : 1), 0) > 30;
  function tinted(q, r, R, look) {
    const pic = album.get(q.tint);
    if (!pic || !canTint(r)) return r;
    let own = null;
    const layers = r.layers.map(l => {
      const I = l.a ? spread(l, R, 24000) : l.items;
      if (!I) return l;
      const t = PH.tint(pic.read, R, I, { own: true, n: 24, pal: palette(look) });
      own = t.own;
      return { items: t.items, tight: l.tight, one: l.one };
    });
    return own ? { ...r, layers, own } : r;
  }

  /* ---------- colours ---------- */
  const tint = PR.tint,
    dark = (h, k) =>
      '#' +
      [1, 3, 5]
        .map(i =>
          round(parseInt(h.slice(i, i + 2), 16) * k)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  const lookOf = (col, w = 34, rim = 5, air = 5, hollow = false) => {
    const light = CO.lum(col.gr) > 0.4,
      L = { w, b: hollow ? max(2, rim) : rim, g: air };
    return {
      gr: col.gr,
      flat: col.mix.map(tint),
      st: {
        w: L.w / 100,
        b: L.b / 100,
        g: L.g / 100,
        colors: col.mix,
        ink: col.edge || (light ? '#14242b' : dark(col.gr, 0.5)),
        bg: col.gr,
        ...(hollow ? { hollow: col.gr } : {}), // the ground shows through the ribbon, and only its two edges are drawn
      },
      ink: col.edge || (light ? '#14242b' : dark(col.gr, 0.5)),
      light,
    };
  };
  const palette = (look, turn = 0) => {
    let L = look.flat.slice();
    const two = look.st.colors
      .map(c => PR.of(c))
      .filter(Boolean)
      .map(q => q.d)
      .filter(c => L.every(d => CO.apart(c, d) > 0.12) && CO.apart(c, look.gr) > 0.16);
    L = L.filter(c => CO.apart(c, look.gr) > 0.1);
    for (const c of two) if (L.length < 4 && L.every(d => CO.apart(c, d) > 0.12)) L.push(c);
    if (!L.length) L = [look.light ? '#14242b' : '#f3e7c9'];
    while (L.length < 3) L.push(CO.blend ? CO.blend(L[0], look.gr, 0.5) : blend(L[L.length - 1], look.gr, 0.38));
    return [look.gr, ...L.slice(turn % L.length), ...L.slice(0, turn % L.length)];
  };
  const blend = (a, b, t) =>
    '#' +
    [1, 3, 5]
      .map(i => {
        const x = parseInt(a.slice(i, i + 2), 16),
          y = parseInt(b.slice(i, i + 2), 16);
        return round(x + (y - x) * t)
          .toString(16)
          .padStart(2, '0');
      })
      .join('');
  const innerGround = c => CO.hush(c, CO.lum(c) > 0.4 ? 0.4 : 1);
  // Use the original page flag even when the part itself has a cut-out region.
  function partStyle(s, index, region) {
    const { col } = s;
    const c = index && col.mix.length > 1 ? { ...col, mix: [...col.mix.slice(1), col.mix[0]] } : col;
    const l = lookOf(c, s.w, s.rim, s.air, s.hollow);
    l.lead = s.lead || '';
    if (s.b) l.mixed = true;
    const ground = index ? blend(c.gr, l.light ? '#000000' : '#ffffff', 0.1) : region.page ? c.gr : innerGround(c.gr);
    if (l.st.hollow) l.st.hollow = ground;
    return { c, l, pal: [ground, ...palette(l).slice(1)] };
  }
  // The editor may lend a cached split. Always derive colour from the unsplit region.
  function split(s, region) {
    return s.b ? G.share[s.how](region, s.share, s.turn) : [region];
  }
  function prepareParts(s, region, regions = split(s, region)) {
    return [s.a, s.b].filter(Boolean).map((q, i) => ({
      q, R: regions[i], ...partStyle(s, i, region),
    }));
  }
  const colAt = (pal, c) => (c <= 0 ? pal[0] : pal[1 + ((c - 1) % (pal.length - 1))]);

  /* ---------- painting ---------- */
  const trail = (c, P, shut) => {
    if (!P.length) return;
    c.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < P.length; i++) c.lineTo(P[i][0], P[i][1]);
    if (shut) c.closePath();
  };
  function runs(items, merge) {
    // figures of one colour that follow one another become one path
    const out = [];
    let last = null;
    const idx = new Map();
    for (const i of items) {
      if (i.skin) continue;
      const k = (i.P ? 'f' : 's' + i.w.toFixed(2) + (i.butt ? 'b' : '')) + i.c + (i.a || '');
      let r = merge ? idx.get(k) : last && last.k == k ? last : null;
      if (!r) {
        r = { k, c: i.c, a: i.a, w: i.P ? 0 : i.w, butt: i.butt, L: [] };
        out.push(r);
        idx.set(k, r);
      }
      r.L.push(i);
      last = r;
    }
    return merge ? out.sort((a, b) => (a.w ? 1 : 0) - (b.w ? 1 : 0)) : out;
  }
  function addFigure(p, i) {
    if (i.P) for (const q of i.P) trail(p, q, true);
    else trail(p, i.L, i.closed);
  }
  const path = r => {
    if (r.path) return r.path;
    const p = new Path2D();
    if (r.batches) for (const batch of r.batches) p.addPath(batch);
    else
      for (let start = 0; start < r.L.length; start += 32) {
        // in short pieces, as tracePaths does: closing a contour takes longer the longer the path already is
        const batch = r.L.length <= 32 ? p : new Path2D();
        for (const i of r.L.slice(start, start + 32)) addFigure(batch, i);
        if (batch !== p) p.addPath(batch);
      }
    return (r.path = p);
  };
  // Some rasterizers cover a coincident hairline once per stroke, others
  // once per contour. Only batch on a canvas that gives the same pixels.
  const RIM_BATCH = 256; // whole contours, in multiples of the 32-figure tracing step
  let separateHairlines;
  function canSplitRims(c, width) {
    if (typeof document === 'undefined') return false;
    const m = c.getTransform();
    if (m.b || m.c || m.a !== m.d || abs(m.a) * width >= 0.99) return false;
    if (separateHairlines == null) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 12;
      const ctx = tile.getContext('2d'), loop = new Path2D();
      loop.rect(2.25, 2.25, 7, 7);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.5;
      const both = new Path2D(loop);
      both.addPath(loop);
      const read = () => ctx.getImageData(0, 0, 12, 12).data;
      ctx.stroke(both);
      const a = read();
      ctx.clearRect(0, 0, 12, 12);
      ctx.stroke(loop);
      ctx.stroke(loop);
      separateHairlines = read().every((v, i) => v === a[i]) && a.some(Boolean);
    }
    return separateHairlines;
  }
  // Keep complete, ordered contours. Reassemble a single path on demand
  // for wider strokes, zoom, synchronous painting or other rasterizers.
  // Adding short paths avoids repeatedly growing a huge point array.
  function* tracePaths(pic) {
    const layers = pic.layers.filter(l => l.items && !l.a && !l.stamp);
    const total = layers.reduce((n, l) => n + l.items.length, 0);
    let count = 0;
    for (const l of layers) {
      l.runs = runs(l.items);
      for (const r of l.runs) {
        const split = pic.part?.f === 'morph' && r.w && !r.a && r.L.length > RIM_BATCH && r.L.every(i => i.closed);
        const p = split ? null : new Path2D();
        if (split) r.batches = [];
        for (let start = 0; start < r.L.length; start += 32) {
          const batch = r.L.length <= 32 ? p : new Path2D();
          const end = min(start + 32, r.L.length);
          for (let i = start; i < end; i++) addFigure(batch, r.L[i]);
          if (p && batch !== p) p.addPath(batch);
          if (split) {
            if (start % RIM_BATCH === 0) r.batches.push(new Path2D());
            r.batches[r.batches.length - 1].addPath(batch);
          }
          count += end - start;
          yield count / total;
        }
        r.path = p;
      }
    }
  }
  const RULE = i => (i.P && i.P.length > 1 ? 'evenodd' : 'nonzero');
  function seal(c, r, col) {
    c.strokeStyle = col;
    c.lineWidth = r.L[0].seal || 0.7;
    c.stroke(path(r));
  }
  function lay(c, r, pal, tight, tone = 0) {
    const col = colAt(pal, r.c + (r.c > 0 ? tone : 0));
    if (r.a) c.globalAlpha = r.a;
    if (r.w) {
      c.strokeStyle = col;
      c.lineWidth = r.w;
      c.lineCap = r.butt ? 'butt' : 'round';
      c.stroke(path(r));
    } else {
      c.fillStyle = col;
      c.fill(path(r), RULE(r.L[0]));
      if (tight) seal(c, r, col);
    }
    if (r.a) c.globalAlpha = 1;
  }
  const middleOf = i => {
    const P = i.P ? i.P[0] : i.L;
    let x = 0,
      y = 0;
    for (const p of P) {
      x += p[0];
      y += p[1];
    }
    return [x / P.length, y / P.length];
  };
  function steps(l, R) {
    // where the cells of a repeat lie, so that the region is covered; from the middle outwards
    if (l.at_ && l.at_.R == R) return l.at_.L;
    const { a, b } = l,
      t = (-(l.turn || 0) * PI) / 180,
      m = N.mids(R),
      r = l.turn ? N.reach(R) : 0,
      bx = R.box,
      D = a[0] * b[1] - a[1] * b[0],
      corners = l.turn
        ? W.ring(16, g => [r * cos(g), r * sin(g)])
        : [
            [bx[0], bx[1]],
            [bx[2], bx[1]],
            [bx[2], bx[3]],
            [bx[0], bx[3]],
          ].map(p => [p[0] - m[0], p[1] - m[1]]);
    let u0 = 1e9,
      u1 = -1e9,
      v0 = 1e9,
      v1 = -1e9;
    for (const [x, y] of corners) {
      const p = l.turn ? [x, y] : [x, y],
        u = (p[0] * b[1] - p[1] * b[0]) / D,
        v = (a[0] * p[1] - a[1] * p[0]) / D;
      u0 = min(u0, u);
      u1 = max(u1, u);
      v0 = min(v0, v);
      v1 = max(v1, v);
    }
    const I = l.box || G.boxOf(l.items.flatMap(i => i.P || [i.L])),
      L = [],
      x0 = l.turn ? -r : bx[0] - m[0],
      x1 = l.turn ? r : bx[2] - m[0],
      y0 = l.turn ? -r : bx[1] - m[1],
      y1 = l.turn ? r : bx[3] - m[1],
      e = 30,
      far = hypot(x1 - x0, y1 - y0) / 2;
    for (let j = floor(v0) - 2; j <= ceil(v1) + 2; j++)
      for (let i = floor(u0) - 2; i <= ceil(u1) + 2; i++) {
        const x = i * a[0] + j * b[0],
          y = i * a[1] + j * b[1];
        if (x + I[2] + e < x0 || x + I[0] - e > x1 || y + I[3] + e < y0 || y + I[1] - e > y1) continue;
        L.push([x, y, hypot(x + (I[0] + I[2]) / 2, y + (I[1] + I[3]) / 2) / far, i, j]);
      }
    {
      let first = 9;
      for (const p of L) first = min(first, p[2]);
      for (const p of L) p[2] -= first;
    }
    if (l.over) L.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    l.at_ = { R, L };
    return L;
  }
  const grown = (o, u, soft = 0.22) => clamp((u * (1 + soft) - min(1, o || 0)) / soft, 0, 1),
    rise = e => 1 - (1 - e) ** 3;
  function prepareStamp(l, pal, k, source) {
    const b = l.box, e = 2,
      w = b[2] - b[0] + 2 * e,
      h = b[3] - b[1] + 2 * e,
      z = min(2 ** (ceil(Math.log2(max(k, 0.05)) * 2) / 2), 3000 / max(w, h)),
      key = z.toFixed(4) + pal.join(),
      Z = l.stamp;
    if (Z.at != key) {
      const S = source ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
      S.width = ceil(w * z);
      S.height = ceil(h * z);
      const x = S.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.setTransform(z, 0, 0, z, -(b[0] - e) * z, -(b[1] - e) * z);
      Z.draw(x, pal, source);
      Z.sheet = S;
      Z.at = key;
    }
    return z;
  }
  // Any drawing can appear in another order than its own: from the middle, from the top, or here and there.
  const WAYS = {
    bloom: (x, y, R, m) => hypot(x - m[0], y - m[1]) / (N.reach(R) || 1),
    sweep: (x, y, R) => (y - R.box[1]) / (R.box[3] - R.box[1] || 1),
    spark: (x, y) => abs(sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1,
  };
  function paintLayer(c, l, R, pal, u, lend, way) {
    // u: how far it has grown, 0 to 1; lend(w, h): an empty canvas; way: a name in WAYS
    c.lineJoin = 'round';
    if (l.plan || l.art) {
      // art: a picture that paints itself, { paint(c, u), svg(ground) }
      const at = l.at || [[0, 0, 1]],
        M = c.getTransform(),
        L = lend(c.canvas.width, c.canvas.height),
        z = L.getContext('2d');
      z.setTransform(1, 0, 0, 1, 0, 0);
      z.globalCompositeOperation = 'source-over';
      z.clearRect(0, 0, L.width, L.height);
      at.forEach(([x, y, s], i) => {
        const v = at.length > 1 ? grown(at.length > 1 ? hypot(x, y) / (N.reach(R) || 1) : 0, u, 0.6) : u;
        if (v <= 0) return;
        z.setTransform(M);
        if (l.about) {
          z.translate(...l.about);
          z.rotate(((l.turn || 0) * PI) / 180);
        }
        z.translate(x, y);
        z.scale(s, s);
        if (l.mid) z.translate(-l.mid[0], -l.mid[1]);
        if (l.cut) {
          z.save();
          z.beginPath();
          const e = 0.6 / s,
            t = z.getTransform(),
            q = 1 / hypot(t.a, t.b);
          z.rect(l.cut[0] - q * 0.5, -1e4, l.cut[1] - l.cut[0] + q, 2e4);
          z.clip();
        }
        if (l.art) l.art.paint(z, v);
        else K.paint(z, l.plan, v >= 1 ? null : K.progress(l.plan, v, at.length > 1));
        if (l.cut) z.restore();
      });
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(L, 0, 0);
      c.restore();
      return;
    }
    way = u < 1 && WAYS[way];
    if (l.play && u < 1 && !way) {
      // a pattern that knows how it came to be: play(u) gives its figures at that moment
      for (const r of runs(l.play(u), true)) lay(c, r, pal, l.tight);
      return;
    }
    if (l.stages && u < 1 && !way) {
      const n = l.stages.length,
        i = min(n - 1, floor(u * n)),
        I = (l.done_ && l.done_[i]) || ((l.done_ = l.done_ || [])[i] = runs(l.stages[i](), true));
      c.globalAlpha = clamp(u * 6, 0, 1);
      for (const r of I) lay(c, r, pal);
      c.globalAlpha = 1;
      return;
    }
    if (l.stamp) {
      // a cell with a photo in it: drawn once at the size it needs, then set down everywhere
      const L = steps(l, R),
        M = c.getTransform(),
        k = hypot(M.a, M.b),
        b = l.box,
        e = 2,
        z = prepareStamp(l, pal, k),
        Z = l.stamp;
      c.save();
      c.translate(...N.mids(R));
      if (l.turn) c.rotate((l.turn * PI) / 180);
      c.imageSmoothingQuality = 'high';
      const mx = (b[0] + b[2]) / 2,
        my = (b[1] + b[3]) / 2;
      for (const [x, y, o] of L) {
        const g = u >= 1 ? 1 : rise(grown(way ? way(x, y, R, [0, 0]) : o, u));
        if (g <= 0) continue;
        c.save();
        c.translate(x + mx, y + my);
        c.scale(g, g);
        c.drawImage(Z.sheet, -mx + b[0] - e, -my + b[1] - e, Z.sheet.width / z, Z.sheet.height / z);
        c.restore();
      }
      c.restore();
      return;
    }
    if (l.a) {
      const L = steps(l, R),
        Q = l.runs || (l.runs = runs(l.items, !l.over)),
        m = N.mids(R);
      c.save();
      c.translate(...m);
      if (l.turn) c.rotate((l.turn * PI) / 180);
      const I = l.box_ || (l.box_ = G.boxOf(l.items.flatMap(i => i.P || [i.L]))),
        mx = (I[0] + I[2]) / 2,
        my = (I[1] + I[3]) / 2,
        one = ([x, y, o, i, j], f) => {
          const e = u >= 1 ? 1 : rise(grown(way ? way(x, y, R, [0, 0]) : o, u));
          if (e <= 0) return;
          c.save();
          c.translate(x, y);
          if (e < 1) {
            c.translate(mx, my);
            c.scale(e, e);
            c.translate(-mx, -my);
          }
          f(l.tones ? (((i + 2 * j) % l.tones) + l.tones) % l.tones : 0);
          c.restore();
        };
      if (l.over)
        for (const p of L)
          one(p, t => {
            for (const r of Q) lay(c, r, pal, l.tight, t);
          });
      else for (const r of Q) for (const p of L) one(p, t => lay(c, r, pal, l.tight, t));
      c.restore();
      return;
    }
    if (u >= 1) {
      for (const r of l.runs || (l.runs = runs(l.items))) lay(c, r, pal, l.tight);
      return;
    }
    const mid = way && N.mids(R);
    for (const [n, i] of l.items.entries()) {
      if (i.skin) continue;
      // a figure without a place of its own comes in the order in which it was drawn
      const p = way && (i.P ? i.m || (i.m = middleOf(i)) : i.L[i.L.length >> 1]),
        o = way ? way(p[0], p[1], R, mid) : (i.o ?? (0.97 * n) / l.items.length),
        e = l.one && !way ? clamp((u - o * 0.96) * l.items.length, 0, 1) : grown(o, u);
      if (e <= 0) continue;
      const col = colAt(pal, i.c);
      if (i.P) {
        const m = i.m || (i.m = middleOf(i)),
          k = rise(e);
        c.save();
        c.translate(m[0], m[1]);
        c.scale(k, k);
        c.translate(-m[0], -m[1]);
        c.fillStyle = col;
        c.beginPath();
        for (const q of i.P) trail(c, q, true);
        c.fill(i.P.length > 1 ? 'evenodd' : 'nonzero');
        c.restore();
      } else {
        c.strokeStyle = col;
        c.lineWidth = i.w;
        c.lineCap = i.butt ? 'butt' : 'round';
        if (e < 1) {
          const l_ =
            i.l ||
            (i.l =
              i.L.reduce((s, p, k) => (k ? s + hypot(p[0] - i.L[k - 1][0], p[1] - i.L[k - 1][1]) : 0), 0) +
              (i.closed ? 50 : 0));
          c.setLineDash([l_ * e, l_ * 2]);
        }
        c.beginPath();
        trail(c, i.L, i.closed);
        c.stroke();
        c.setLineDash([]);
      }
    }
  }
  const outline = R => {
    if (R.path) return R.path;
    const p = new Path2D();
    for (const q of R.rings) trail(p, q, true);
    return (R.path = p);
  };
  function finish(scan) {
    let step;
    do step = scan.next(); while (!step.done);
    return step.value;
  }
  function paint(c, pics, o) {
    finish(paintSteps(c, pics, o, false));
  }
  function* paintSteps(c, pics, o, sliced = true) {
    let done = 0;
    const total = sliced ? pics.reduce((sum, p) => sum + p.layers.reduce((n, l) => n + (l.runs?.length || 1), 0), 0) : 0;
    // pics: what make() gave, with pal and ground; o: { u, lend, edge, ink, R }
    for (const p of pics) {
      const cut = !p.R.page || pics.length > 1;
      c.save();
      if (cut) {
        if (p.ground) {
          c.fillStyle = p.ground;
          c.fill(outline(p.R), 'evenodd');
        }
      }
      if (p.clip !== false) c.clip(outline(p.R), 'evenodd');
      for (const l of p.layers) {
        if (l.within) {
          c.save();
          c.clip(outline(l.within), 'evenodd');
          c.fillStyle = p.ground;
          c.fill(outline(l.within), 'evenodd');
        }
        // Keep compound fills and the thin seal shared by adjacent tiles intact.
        if (sliced && o.u === 1 && l.runs && !l.a && !l.stamp && !l.plan && !l.art) {
          c.lineJoin = 'round';
          let queued = 0;
          for (const r of l.runs) {
            if (r.batches && canSplitRims(c, r.w)) {
              for (const [i, batch] of r.batches.entries()) {
                lay(c, { ...r, path: batch }, p.pal, l.tight);
                c.getImageData(0, 0, 1, 1);
                yield (done + (i + 1) / r.batches.length) / total;
              }
              queued = 0;
              done++;
              continue;
            }
            // A dense Morph fill and its seam stroke can each take a frame.
            // Flush them separately without breaking the winding or stroke.
            if (p.part?.f === 'morph' && l.tight && !r.w && !r.a && r.L.length > 64) {
              lay(c, r, p.pal, false);
              c.getImageData(0, 0, 1, 1);
              yield (done + 0.5) / total;
              seal(c, r, c.fillStyle);
            } else lay(c, r, p.pal, l.tight);
            // Deferred canvases otherwise rasterize the entire queue at
            // drawImage/toBlob. Reading one pixel flushes a bounded batch.
            queued += r.L.length;
            if (r.L.length > 64 || queued >= 512) {
              c.getImageData(0, 0, 1, 1);
              queued = 0;
            }
            yield ++done / total;
          }
        } else {
          paintLayer(c, l, p.R, p.pal, o.u == null ? 1 : o.u, o.lend, o.way);
          if (sliced) yield ++done / total;
        }
        if (l.within) c.restore();
      }
      c.restore();
    }
    if (o.edge > 0 && !pics.some(p => p.risen)) {
      c.lineJoin = 'round';
      c.lineWidth = o.edge;
      c.strokeStyle = o.ink;
      const L = o.R.page ? [] : [o.R];
      if (pics.length > 1 && o.seam) L.unshift(pics[1].R);
      for (const r of L) c.stroke(outline(r));
    }
  }
  function paintRule(c, p, k, col) {
    // the net, the mirrors and the turning points behind a pattern; k: pixels to a unit
    c.save();
    c.clip(outline(p.R), 'evenodd');
    c.strokeStyle = c.fillStyle = col;
    c.lineCap = 'butt';
    const w = 1.6 / k,
      m = N.mids(p.R),
      r = N.reach(p.R),
      netOf = (a, b, s, far = r * 1.5) => {
        const D = a[0] * b[1] - a[1] * b[0];
        c.beginPath();
        for (const [e, f] of [
          [a, b],
          [b, a],
        ]) {
          const h = abs(D) / hypot(...e),
            n = ceil(far / h);
          for (let i = -n; i <= n; i++) {
            const l = (far * 2) / hypot(...e);
            c.moveTo(i * f[0] - e[0] * l, i * f[1] - e[1] * l);
            c.lineTo(i * f[0] + e[0] * l, i * f[1] + e[1] * l);
          }
        }
        c.lineWidth = s;
        c.stroke();
      };
    for (const q of p.rule || []) {
      if (q.dot) {
        c.beginPath();
        c.arc(...q.dot, 3 / k, 0, TAU);
        c.fill();
        continue;
      }
      if (q.L) {
        c.lineWidth = w;
        c.beginPath();
        trail(c, q.L, q.closed);
        c.stroke();
        continue;
      }
      c.save();
      c.translate(...(q.about || m));
      if (q.turn) c.rotate((q.turn * PI) / 180);
      if (q.net) netOf(...q.net, w);
      if (q.signs) {
        const { F, turns, lines } = q.signs,
          far = r * 1.5;
        c.globalAlpha = 0.45;
        netOf(F.a, F.b, w);
        c.globalAlpha = 1;
        const cells = [];
        const D = hypot(...F.a),
          n = ceil(r / min(D, hypot(...F.b))) + 1;
        for (let i = -n; i <= n; i++)
          for (let j = -n; j <= n; j++) cells.push([i * F.a[0] + j * F.b[0], i * F.a[1] + j * F.b[1]]);
        const drawn = new Set();
        for (const l of lines)
          for (const [x, y] of cells) {
            const e = [cos(l.g), sin(l.g)],
              off = l.off + (y * e[0] - x * e[1]),
              key = round((((l.g % PI) + PI) % PI) * 100) + ',' + round(off * 4);
            if (abs(off) > far || drawn.has(key)) continue;
            drawn.add(key);
            c.setLineDash(l.glide ? [7 / k, 6 / k] : []);
            c.lineWidth = l.glide ? w : 2.6 / k;
            c.beginPath();
            c.moveTo(-e[1] * off - e[0] * far, e[0] * off - e[1] * far);
            c.lineTo(-e[1] * off + e[0] * far, e[0] * off + e[1] * far);
            c.stroke();
          }
        c.setLineDash([]);
        for (const t of turns)
          for (const [x, y] of cells) {
            const X = x + t.p[0],
              Y = y + t.p[1];
            if (hypot(X, Y) > far) continue;
            const s = 7 / k;
            c.beginPath();
            if (t.n == 2) c.ellipse(X, Y, s, s * 0.5, 0.6, 0, TAU);
            else
              trail(
                c,
                W.ring(t.n, a => [X + s * cos(a), Y + s * sin(a)]),
                true,
              );
            c.fill();
          }
      }
      c.restore();
    }
    c.restore();
  }

  /* ---------- the same as SVG ---------- */
  const n1 = v => {
      const s = v.toFixed(1);
      return s.endsWith('.0') ? s.slice(0, -2) : s;
    },
    dOf = (P, shut) => 'M' + P.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + (shut ? 'Z' : ''),
    figureSvg = i => i.P ? i.P.map(q => dOf(q, true)).join('') : dOf(i.L, i.closed),
    runSvg = (r, pal, tight, tone = 0, d = r.L.map(figureSvg).join('')) => {
      const col = colAt(pal, r.c + (r.c > 0 ? tone : 0)),
        a = r.a ? ` opacity="${r.a}"` : '';
      return r.w
        ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${r.w.toFixed(2)}" stroke-linecap="${r.butt ? 'butt' : 'round'}" stroke-linejoin="round"${a}/>`
        : `<path d="${d}" fill="${col}"${RULE(r.L[0]) == 'evenodd' ? ' fill-rule="evenodd"' : ''}${tight ? ` stroke="${col}" stroke-width="${r.L[0].seal || 0.7}" stroke-linejoin="round"` : ''}${a}/>`;
    };
  function svg(pics, o) {
    return finish(svgSteps(pics, o));
  }
  function* svgSteps(pics, o) {
    const total = pics.reduce((sum, p) => sum + p.layers.reduce((n, l) => n + (l.items?.length || 0), 0), 0);
    let done = 0;
    // o: { box, bg, edge, ink, R, seam }
    // Dense raster patterns magnify even a tenth of a unit of rounding.
    // Use the same bounds and centre as the canvas for exact stamps.
    const B = o.box,
      coord = pics.some(p => p.layers.some(l => l.stamp?.exact)) ? String : n1,
      defs = [],
      body = [],
      shape = (R, id) =>
        `<clipPath id="${id}"><path clip-rule="evenodd" d="${R.rings.map(q => dOf(q, true)).join('')}"/></clipPath>`;
    let uid = 0;
    for (const [n, p] of pics.entries()) {
      let s = '';
      for (const l of p.layers) {
        if (l.plan || l.art) {
          const id = 'p' + n + uid++,
            big = [-4000, -4000, 4000, 4000],
            raw = (l.art ? l.art.svg(p.ground) : K.svg(l.plan, {
              box: l.at ? [l.plan.box[0] - 60, l.plan.box[1] - 60, l.plan.box[2] + 60, l.plan.box[3] + 60] : big,
              bg: null,
            }))
              .replace(/^<svg[^>]*>/, '')
              .replace(/<\/svg>$/, '')
              .replace(/id="/g, `id="${id}`)
              .replace(/url\(#/g, `url(#${id}`),
            D = raw.match(/^<defs>[\s\S]*?<\/defs>/),
            d = D ? D[0].slice(6, -7) : '',
            b = D ? raw.slice(D[0].length) : raw;
          defs.push(d);
          if (!l.at) {
            s += b;
            continue;
          }
          const cut = l.cut
            ? `<clipPath id="${id}c"><rect x="${l.cut[0]}" y="-4000" width="${l.cut[1] - l.cut[0]}" height="8000"/></clipPath>`
            : '';
          if (l.at.length == 1) {
            const [x, y, k] = l.at[0];
            s += `<g transform="translate(${n1(x)} ${n1(y)})scale(${k.toFixed(4)})">${b}</g>`;
            continue;
          }
          defs.push(cut, `<g id="${id}g"${l.cut ? ` clip-path="url(#${id}c)"` : ''}>${b}</g>`);
          const T = l.at
            .map(
              ([x, y, k]) =>
                `<use href="#${id}g" transform="translate(${n1(x)} ${n1(y)})scale(${k.toFixed(4)})${l.mid ? `translate(${n1(-l.mid[0])} ${n1(-l.mid[1])})` : ''}"/>`,
            )
            .join('');
          s += l.about ? `<g transform="translate(${l.about.map(n1).join(' ')})rotate(${l.turn || 0})">${T}</g>` : T;
          continue;
        }
        if (l.stamp) {
          const id = 's' + n + uid++,
            L = steps(l, p.R),
            m = N.mids(p.R),
            z = l.stamp.svg(id, p.pal, o.images?.get(l));
          defs.push(z.defs, `<g id="${id}">${z.body}</g>`);
          s += `<g transform="translate(${coord(m[0])} ${coord(m[1])})${l.turn ? `rotate(${l.turn})` : ''}">${L.map(([x, y]) => `<use href="#${id}" x="${x.toFixed(3)}" y="${y.toFixed(3)}"/>`).join('')}</g>`;
          continue;
        }
        if (l.a) {
          const Q = runs(l.items, !l.over),
            L = steps(l, p.R),
            m = N.mids(p.R),
            tones = l.tones || 1,
            id = 'c' + n + uid++;
          const sets = l.over ? [Q] : Q.map(r => [r]);
          let t = '';
          sets.forEach((S, i) => {
            for (let z = 0; z < tones; z++)
              defs.push(`<g id="${id}_${i}_${z}">${S.map(r => runSvg(r, p.pal, l.tight, z)).join('')}</g>`);
            t += L.map(
              ([x, y, , u, v]) =>
                `<use href="#${id}_${i}_${(((u + 2 * v) % tones) + tones) % tones}" x="${n1(x)}" y="${n1(y)}"/>`,
            ).join('');
          });
          s += `<g transform="translate(${n1(m[0])} ${n1(m[1])})${l.turn ? `rotate(${l.turn})` : ''}">${t}</g>`;
          continue;
        }
        {
          const paths = [];
          for (const r of runs(l.items)) {
            const d = [];
            for (const item of r.L) {
              d.push(figureSvg(item));
              if (++done % 16 === 0) yield done / total;
            }
            paths.push(runSvg(r, p.pal, l.tight, 0, d.join('')));
          }
          const t = paths.join('');
          if (l.within) {
            const id = 'w' + n + uid++;
            defs.push(shape(l.within, id));
            s += `<g clip-path="url(#${id})"><path fill-rule="evenodd" d="${l.within.rings.map(q => dOf(q, true)).join('')}" fill="${p.ground}"/>${t}</g>`;
          } else s += t;
        }
      }
      const cut = !p.R.page || pics.length > 1,
        id = 'r' + n;
      if (p.clip !== false) defs.push(shape(p.R, id));
      body.push(
        (cut && p.ground
          ? `<path fill-rule="evenodd" d="${p.R.rings.map(q => dOf(q, true)).join('')}" fill="${p.ground}"/>`
          : '') + (p.clip !== false ? `<g clip-path="url(#${id})">${s}</g>` : s),
      );
    }
    let edge = '';
    if (o.edge > 0 && !pics.some(p => p.risen)) {
      const L = o.R.page ? [] : [o.R];
      if (pics.length > 1 && o.seam) L.unshift(pics[1].R);
      edge = L.map(
        r =>
          `<path d="${r.rings.map(q => dOf(q, true)).join('')}" fill="none" stroke="${o.ink}" stroke-width="${n1(o.edge)}" stroke-linejoin="round"/>`,
      ).join('');
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[B[0], B[1], B[2] - B[0], B[3] - B[1]].map(coord).join(' ')}" width="${round(B[2] - B[0])}" height="${round(B[3] - B[1])}">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${o.bg ? `<rect x="${coord(B[0])}" y="${coord(B[1])}" width="${coord(B[2] - B[0])}" height="${coord(B[3] - B[1])}" fill="${o.bg}"/>` : ''}${body.join('')}${edge}</svg>`;
  }
  const inks = p => (p.own ? (p.whole && p.layers[0] && !p.layers[0].stamp ? p.own : [p.ground, ...p.own]) : null); // the colours a pattern brings with it
  const O = {
    cutOf,
    LEADS,
    leadsOf,
    leadOf,
    album,
    canTint,
    canBend,
    inks,
    FAM,
    by,
    start,
    tuned,
    knobsOf,
    clean,
    make,
    lookOf,
    split,
    prepareParts,
    partStyle,
    innerGround,
    palette,
    colAt,
    paint,
    paintSteps,
    prepareStamp,
    svgSteps,
    paintRule,
    svg,
    outline,
    blend,
    steps,
    runs,
    tracePaths,
    lay,
  };
  if (node) module.exports = O;
  else root.Atlas = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
