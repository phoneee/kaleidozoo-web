/* The page: a sheet to draw on freely, five more instruments, playback and saving.
   Geometry lives in engine, surface, curves and fills; shapes, brushes' cloth and the eraser in objects; stamps in stamps;
   what an instrument builds in instruments; painting in render and paint. */
'use strict';
{
  const K = Knot,
    P3 = Paint,
    SF = Surface,
    SH = Shapes,
    ST = Stamps,
    PR = Prints,
    CO = Colour,
    MO = Motifs,
    { tint } = PR,
    { PATS, STAR, PQ, ONE } = SH,
    { INS, get, put: putIn, file: MESH } = Instruments,
    TAU = Math.PI * 2,
    $ = i => document.getElementById(i),
    { min, max, abs, round, floor, hypot, atan2, cos, sin } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const cv = $('cv'),
    cx = cv.getContext('2d'),
    layer = document.createElement('canvas'),
    calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
    narrow = matchMedia('(max-width:860px) and (min-height:501px)'),
    esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

  /* ---------- choices ---------- */
  const BRUSHES = [
    // key, name: n4 is a line of four strands, the others are what an area is filled with
    ['n1', 'Cord'],
    ['n2', 'Twist'],
    ['n4', 'Braid'],
    ['n6', 'Wide braid'],
    ['n8', 'Broad braid'],
    ['free', 'Knotwork'],
    ['motif', 'Picture'],
    ['basket', 'Basket'],
    ['kagome', 'Kagome'],
    ['star6', 'Stars 6'],
    ['star8', 'Stars 8'],
    ['star12', 'Stars 12'],
    ['rosette', 'Rosettes'],
    ['spiral', 'Spiral'],
    ['maze', 'Maze'],
    ['hyp', 'Hyperbolic'],
    ['sq', 'Square'],
    ['dia', 'Diagonal'],
    ['tri', 'Three-way'],
    ['hexa', 'Honeycomb'],
    ['ring', 'Radial'],
    ['hole', 'Cut out'],
  ];
  const KIT = [
    ['pick', 'Select', 'M6 3l12 9-6 1.200L15 20l-3 1-3-7-3 3.500z'],
    ['line', 'Line', 'M4 18C7 6 10 6 12 12s5 6 8-6'],
    ['fill', 'Fill', 'M12 4c5 0 8 3 8 7s-3 9-8 9-8-3-8-8 3-8 8-8zM7 9l8 9M9.500 6l8.500 9.500M6 13l5 6'],
    ['stamp', 'Shapes', 'M12 3.500 8.200 10h7.600zM4 14h6v6H4zM17 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    [
      'erase',
      'Erase',
      'M8 20l-4.300-4.300a1.500 1.500 0 0 1 0-2.100L13 4.300a1.500 1.500 0 0 1 2.100 0l4.600 4.600a1.500 1.500 0 0 1 0 2.100L11 20zM8.300 9.200l6.500 6.500M7 20h13',
    ],
  ];
  const FOLDS = [
    [1, false, 'Off'],
    [1, true, 'Mirror'],
    [2, false, '2'],
    [3, false, '3'],
    [4, false, '4'],
    [5, false, '5'],
    [6, false, '6'],
    [8, false, '8'],
    [12, false, '12'],
  ];
  const GROUND = ['#103c43', '#8f1d18', '#17120f', '#fbf8f0'],
    PAL = [
      ['#f3e7c9'],
      ['#f3e7c9', '#ff7a5c'],
      ['#f3e7c9', '#ff7a5c', '#7fc8c0', '#e3b04b'],
      ['#e0533a', '#e8b931', '#4fa384', '#6b8ee0', '#f4ead2'],
      ['#14242b'],
      ['#14242b', '#c0392b'],
      ['#f3e7c9', '#ff7a5c', '#7fc8c0', '#e3b04b', '#c3a5ea', '#8fb6f2'],
      ['#efe6d2', '#f2a65a', '#7fb2e5', '#d9739b'],
      ['#f1ead0', '#c9d66b', '#e58b4a', '#7fb89a'],
      ['#4a1f1a', '#1f5c5a', '#a63d22'],
      ['#7a1f3d', '#2b3a67', '#b3502f', '#2f6b5a'],
      ['#f3e7c9', '#e3b04b'],
    ];
  const LOOKS = [
      ['Ribbon', { w: 30, b: 5, g: 5 }],
      ['Wide', { w: 38, b: 5, g: 4 }],
      ['Broad', { w: 42, b: 5, g: 2 }],
      ['Hollow', { w: 27, b: 5, g: 0, hollow: 1 }],
      ['Thin', { w: 11, b: 0, g: 7 }],
      ['Hairline', { w: 5, b: 0, g: 0 }],
    ],
    LOOK = Object.fromEntries(LOOKS),
    ORDER = ['draw', 'weave', 'ropes', 'knots', 'splines', 'grammar'];
  const STEP = {
    shape: ['Shape', 'The shape as drawn.'],
    graph: ['Graph', 'A graph is laid over the shape: a line becomes a ladder, an area becomes a net.'],
    cross: ['Crossings', 'Every edge gets one crossing, in its middle.'],
    trace: ['Strands', 'Follow a strand over and under in turn until it is back where it began.'],
    turn: ['Turn', ''],
    morph: ['Motion', ''],
    sweep: ['Sweep', ''],
    grow: ['Rules', ''],
  };

  /* ---------- state: Z holds every instrument's drawing, D is the one on screen ---------- */
  const COMMON = () => ({
    look: { ...LOOKS[0][1] },
    pal: 1,
    one: '',
    mix: null,
    gr: GROUND[0],
    gp: '',
    edge: '',
    sec: 9,
    own: false,
    steps: true,
    tog: false,
    auto: true,
    spin: true,
  });
  const drawFresh = () => ({
      ...COMMON(),
      o: [],
      cell: 40,
      gaps: 0,
      seed: 1,
      single: false,
      point: 50,
      tip: true,
      walls: [],
    }),
    freshAt = i => (i == 'draw' ? drawFresh() : { ...COMMON(), ...INS[i].fresh() }),
    BROAD = { w: 42, b: 5, g: 5 };
  let nid = 1,
    U = {
      tool: 'draw',
      mode: 'line',
      n: 4,
      pat: 'free',
      stamp: 'heart',
      wide: 1.7,
      lay: 1,
      order: 40,
      pq: '4,5',
      curve: false,
      sym: 1,
      mir: false,
      loop: false,
      show: false,
      cell: 0,
      col: '',
      ang: 0,
      rot: 0,
      mot: 'flake',
      once: false,
      hold: false,
      tune: false,
      side: true,
      met: false,
    },
    Z = { ins: 'draw', at: {} },
    D = drawFresh(),
    sel = null,
    also = [],
    nodes = false,
    dot = -1,
    open_ = '',
    film = false,
    sheet = false,
    extra = null; // U: the brush and what else is remembered; sel: the shape being changed; open_: which small window is open
  let pic = { kind: 'flat', count: [0, 0], facts: [] },
    over = null,
    plan,
    knot,
    TL,
    ms = 0,
    V = { k: 1, x: 0, y: 0 },
    W = 0,
    H = 0,
    clock = 9,
    playing = false,
    last = 0,
    act = null,
    hover = null,
    hist = [],
    hi = -1,
    stamp = 0;
  const num = (v, a, b, z) =>
    v != null && v !== '' && typeof v != 'boolean' && Number.isFinite(+v) ? clamp(+v, a, b) : z;
  function common(d, f) {
    for (const k of ['own', 'steps', 'tog', 'auto', 'spin']) if (typeof d[k] == 'boolean') f[k] = d[k];
    f.sec = num(d.sec, 2, 60, 9);
    f.pal = num(d.pal, 0, PAL.length - 1, 1) | 0;
    if (/^#[0-9a-f]{6}$/i.test(d.gr)) f.gr = d.gr;
    if (PR.valid(d.one)) f.one = d.one;
    if (Array.isArray(d.mix)) {
      const m = d.mix.filter(PR.valid).slice(0, 8);
      if (m.length) f.mix = m;
    }
    if (PR.paper(d.gp)) f.gp = d.gp;
    if (/^#[0-9a-f]{6}$/i.test(d.edge)) f.edge = d.edge;
    if (d.look)
      f.look = {
        w: num(d.look.w, 3, 60, 30),
        b: num(d.look.b, 0, 12, 5),
        g: num(d.look.g, 0, 14, 5),
        ...(d.look.hollow ? { hollow: 1 } : {}),
      };
    return f;
  }
  const clean = d => {
    const f = drawFresh();
    if (!d || !Array.isArray(d.o)) return f;
    f.o = d.o
      .slice(0, 200)
      .map(SH.clean)
      .filter(Boolean)
      .map(o => ({ id: nid++, ...o }));
    f.cell = num(d.cell, 16, 120, 40);
    f.gaps = num(d.gaps, 0, 100, 0);
    f.seed = num(d.seed, 1, 1e6, 1) | 0;
    f.point = num(d.point, 0, 100, 50);
    for (const k of ['single', 'tip']) if (k in d) f[k] = !!d[k];
    if (Array.isArray(d.walls))
      f.walls = d.walls
        .slice(0, 3000)
        .map(w => ({ x: num(w.x, -1e5, 1e5, 0), y: num(w.y, -1e5, 1e5, 0), s: num(w.s, 0, 2, 0) | 0 }));
    return common(d, f);
  };
  const cleanAt = (i, d) =>
      i == 'draw'
        ? clean(d)
        : i == 'chart'
          ? craft.clean(d)
          : { ...common(d || {}, COMMON()), ...INS[i].clean(d || {}) },
    cleanAll = z => {
      if (z && z.mesh && typeof z.mesh.text == 'string') {
        MESH.text = z.mesh.text.slice(0, 2e6);
        MESH.name = String(z.mesh.name || 'model').slice(0, 60);
      }
      const o = { ins: 'draw', at: {} };
      if (!z) return o;
      if (Array.isArray(z.o)) {
        o.at.draw = clean(z);
        return o;
      }
      const ALL = [...ORDER, 'chart'];
      if (ALL.includes(z.ins)) o.ins = z.ins;
      for (const i of ALL) if (z.at && z.at[i]) o.at[i] = cleanAt(i, z.at[i]);
      return o;
    };
  const pack = () => {
      Z.at[Z.ins] = D;
      return Z;
    },
    keep = () => {
      try {
        localStorage.setItem(
          'knot2',
          JSON.stringify({ Z: pack(), U, ...(MESH.text && MESH.text.length < 6e5 ? { mesh: MESH } : {}) }),
        );
      } catch (e) {
        /* private window or full */
      }
    };
  const commit = () => {
    const s = JSON.stringify(pack());
    if (s == hist[hi]) return;
    hist = hist.slice(max(0, hi - 79), hi + 1);
    hist.push(s);
    hi = hist.length - 1;
    $('undo').disabled = hi < 1;
    $('redo').disabled = true;
    keep();
  };
  const step = d => {
    if (act) cancel();
    settle();
    if (!hist[hi + d]) return;
    hi += d;
    const was = Z.ins;
    Z = JSON.parse(hist[hi]);
    D = Z.at[Z.ins];
    sel = (sel && Z.ins == 'draw' && D.o.find(o => o.id == sel.id)) || null;
    also = sel ? also.map(q => D.o.find(o => o.id == q.id)).filter(Boolean) : [];
    if (!sel) nodes = false;
    $('undo').disabled = hi < 1;
    $('redo').disabled = hi >= hist.length - 1;
    keep();
    done();
    if (was != Z.ins) side();
    build();
    panel();
    if (STEPS[Z.ins]) dock();
    hello();
    if (was != Z.ins) fit();
  };

  /* ---------- colour ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    lum = h => {
      const [r, g, b] = rgb(h).map(v => ((v /= 255) < 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
    dark = (h, k) =>
      '#' +
      rgb(h)
        .map(v =>
          round(v * k)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  const contrast = (a, b) => {
      const x = lum(a) + 0.05,
        y = lum(b) + 0.05;
      return x > y ? x / y : y / x;
    },
    inks = () => (D.mix ? D.mix : D.one ? [D.one] : PAL[D.pal]),
    light = () => lum(D.gr) > 0.4;
  const style = () => {
      const L = D.look,
        c = inks();
      return {
        w: L.w / 100,
        b: L.b / 100,
        g: L.g / 100,
        colors: L.hollow ? [D.gr] : c,
        ink: L.hollow ? tint(c[0]) : D.edge || (light() ? '#14242b' : dark(D.gr, 0.5)),
        bg: D.gr,
        ...(L.hollow ? { all: c.join() } : {}),
      };
    },
    hot = () =>
      light()
        ? CO.apart(D.gr, '#c8371b') > 0.28
          ? '#c8371b'
          : '#0b4a54'
        : CO.apart(D.gr, '#ff7a5c') > 0.3
          ? '#ff7a5c'
          : '#ffe08a';

  /* ---------- colour pairs: what the page wears ---------- */
  const FEASTS = (L => [...L.filter(f => !f.at), ...L.filter(f => f.at)])(CO.order()),
    SEASON = null, // colours for any day come first; no feast dresses a new page by itself
    THEMES = FEASTS.flatMap(f => f.themes),
    worn = d => ({ pal: d.pal, one: d.one, mix: d.mix && d.mix.slice(), gr: d.gr, gp: d.gp, edge: d.edge }),
    wears = t => D.gr == t.gr && D.gp == t.gp && !!D.mix && D.mix.join() == t.mix.join();
  let tab = 'themes',
    feast = FEASTS[0].id,
    rib = 0,
    mending = 'page',
    said = ''; // rib: the ribbon of the page that is open for changing; mending: that one, or the shape's own
  const carry = q =>
    D && D.mix
      ? { ...q, ...worn(D), look: D.look.w > q.look.w && !q.look.hollow ? { ...q.look, w: max(q.look.w, 38) } : q.look }
      : q; // another starting point in the same dress
  const follow = (was, now) => {
    let any = false;
    if (Z.ins == 'draw')
      for (const o of [...D.o, U]) {
        const i = typeof o.col == 'string' && o.col ? was.indexOf(o.col) : -1;
        if (i < 0 || o.col === now[i % now.length]) continue;
        o.col = now[i % now.length];
        any = any || o != U;
      }
    return any;
  }; // a shape that wears a ribbon of the page wears what becomes of it
  const roomy = () => {
    const L = D.look,
      has = inks().some(PR.of),
      same = q => ['w', 'b', 'g'].every(k => L[k] == q[k]) && !L.hollow;
    if (has && same(LOOK.Ribbon)) D.look = { ...LOOK.Wide };
    else if (!has && same(LOOK.Wide)) D.look = { ...LOOK.Ribbon };
  }; // a print asks for a little more width than a plain ribbon
  const redress = (again, live_) => {
    again ? build(null, live_) : restyle();
    if (live_) {
      samples();
      return;
    }
    commit();
    dock();
    pop();
    if (tuned()) panel();
    hello();
  };
  function wear(t) {
    settle();
    said = '';
    const again = follow(inks(), t.mix);
    Object.assign(D, { gr: t.gr, mix: t.mix.slice(), one: '', gp: t.gp || '', edge: t.edge || '' });
    rib = min(rib, D.mix.length - 1);
    roomy();
    redress(again);
  }
  const mine = () => (Z.ins == 'draw' ? sel || U : null),
    ownOf = o => (o && typeof o.col == 'string' && !inks().includes(o.col) ? o.col : ''),
    target = () => {
      const o = mine(),
        c = ownOf(o);
      if (c && mending == 'own') return { c, o };
      rib = clamp(rib, 0, inks().length - 1);
      return { c: inks()[rib], i: rib };
    };
  function dip(v, live_) {
    // a new pair of colours, or a new print, for the ribbon that is open
    settle();
    const t = target();
    let again = false;
    if (t.o) {
      for (const q of sel ? chosen() : [t.o]) if (q.col === t.c) q.col = v;
      again = t.o == sel;
    } else {
      const was = inks(),
        now = was.map((c, i) => (i == t.i ? v : c));
      again = follow(was, now);
      D.mix = now;
      D.one = '';
      roomy();
    }
    redress(again, live_);
  }
  const fresh = () => {
      const have = inks().map(tint),
        L = ['three', 'near', 'opposite'].flatMap(r => CO.partners(have[0], r, D.gr));
      return L.find(c => have.every(h => CO.apart(h, tint(c)) > 0.12)) || CO.seen('#8fb6f2', D.gr);
    },
    halves = c => {
      const q = PR.of(c);
      return q ? [q.c, q.d, q.p] : [tint(c), '', 'plain'];
    };

  /* ---------- Draw: from the drawing to a knot ---------- */
  const { ends, edge, box: boxOf } = SH,
    sizeOf = o => SH.sizeOf(D, o),
    sayOf = id =>
      extra && extra.id == id
        ? extra
        : (over && over.by && over.by.find(o => o.id == id)) || hand.find(o => o.id == id) || D.o.find(o => o.id == id),
    own = id => {
      const o = sayOf(id),
        c = o ? o.col : '';
      return c === '' || c == null ? null : typeof c == 'number' ? PAL[c % PAL.length] : [c];
    }; // the colours a shape has for itself
  const styled = (st, id) => {
    const c = own(id);
    return !c ? st : D.look.hollow ? { ...st, ink: tint(c[0]) } : { ...st, colors: c };
  };

  let hand = []; // the shapes that are being tried out
  /* ---------- building: anything -> pic -> something to paint ---------- */
  const NONE = { strands: [], crossings: [], graph: { V: [], E: [] } },
    RD = 290,
    RS = 236,
    EYE = {
      ball: SF.mul(SF.move(1, 0.5, 0.9), SF.spin(1, 0.3)),
      torus: SF.move(1, 0.9, TAU / 4),
      eight: SF.move(1, 0.45, 1.9),
      vase: SF.move(1, 0.3, -TAU / 4),
      knot: SF.move(1, 0.42, 1.1),
      one: SF.one(),
    };
  function build(more, quick, less) {
    // more: a shape that is still in the hand; less: one that is left out for now
    const t = performance.now();
    extra = more || null;
    over = null;
    hand = [];
    rest = [];
    clearTimeout(resting);
    if (Z.ins == 'chart') {
      pic = { kind: 'chart', count: [1, 0], facts: [], parts: [], bent: [], layers: [] };
      knot = NONE;
      plan = TL = hover = null;
      craft.build();
      $('err').hidden = true;
      $('stat').textContent = '';
      $('stage').classList.remove('lite');
      bar();
      ask();
      return;
    }
    if (Z.ins == 'draw') pic = SH.weave(less ? { ...D, o: D.o.filter(o => !less.includes(o)) } : D, extra, quick);
    else pic = INS[Z.ins].build(D);
    knot = pic.knot || NONE;
    hover = null;
    restyle();
    ms = performance.now() - t;
    load = quick ? ms : ms * 0.5;
  }
  const duo = c => {
    const a = tint(c),
      q = PR.of(c);
    if (q) return [a, q.d];
    const L = inks()
      .map(tint)
      .filter(d => CO.apart(a, d) > 0.2)
      .sort((x, y) => CO.apart(a, y) - CO.apart(a, x));
    return [a, L[0] || CO.mates(a)[0][1]];
  }; // the two colours of a woven picture: those of its ribbon, or a plain ribbon and the one that differs most from it
  const ink = p => {
      if (p.parts)
        for (const z of p.parts)
          for (const q of z.knot.strands) {
            if (z.motif) {
              const c = own(q.by),
                [a, b] = duo(c ? c[0] : inks()[((sayOf(q.by) || {}).tone || 0) % inks().length]),
                h = D.look.hollow,
                v = q.cloth == 1 ? b : a;
              q.ink = h ? null : v;
              q.rim = h ? v : null;
              continue;
            }
            const c = own(q.by),
              i = c && c[q.rank % c.length];
            q.ink = c && !D.look.hollow ? i : null;
            q.rim = c && D.look.hollow ? tint(i) : null;
          }
      return p;
    },
    ready_ = new WeakMap(),
    kept = (o, st, f) => {
      const k = JSON.stringify(st),
        h = ready_.get(o);
      if (h && h.k == k) return h.v;
      const v = f();
      ready_.set(o, { k, v });
      return v;
    },
    planned = (p, st) =>
      p.parts.length
        ? K.stack(
            p.parts.map(z =>
              K.under(
                kept(z.knot, st, () => K.plan(z.knot, z.cell, st)),
                z.hide,
                z.halo,
              ),
            ),
          )
        : K.plan(NONE, 40, st),
    bents = (p, st) =>
      (p.bent || []).map(g => {
        const s = styled(st, g.by);
        const b = kept(g.g || g, [s, D.single], () => P3.bands(paintable(g), s, g.unit));
        return g.hide ? { ...b, hide: g.hide } : b;
      }),
    seen_ = (c, b, f) => {
      if (!b.hide) return f();
      c.save();
      for (const h of b.hide) c.clip(K.veiled(h), 'evenodd');
      f();
      c.restore();
    }; // what has not changed is not planned again
  function aside(L) {
    // on a full page only what is in the hand is woven while it moves, and laid on top of the rest
    const t = performance.now(),
      st = style();
    hand = L;
    extra = L[0] || null;
    const p = ink(SH.weave({ ...D, o: L.slice(1), walls: [] }, extra, true));
    over = {
      plan: planned(p, st),
      layers: bents(p, st),
      lay: (over && over.lay) || document.createElement('canvas'),
      by: L,
      ms: performance.now() - t,
      n: (over ? over.n : 0) + 1,
    };
  }
  /* a quick hand must not wait for a full page: its strokes lie on top until it rests, then they are woven in */
  let rest = [],
    resting = 0;
  const settle = () => {
      if (!rest.length) return;
      const L = rest;
      build();
      const none = L.filter(o => !there(o));
      if (none.length) D.o = D.o.filter(o => !none.includes(o));
      if (tuned()) panel();
    },
    later = () => {
      clearTimeout(resting);
      resting = setTimeout(() => (act || fingers.size ? later() : settle()), 450);
    };
  function restyle() {
    stamp++;
    const st = style(),
      k = pic.kind;
    pic.thin = pic.wide = null;
    pic.now = new Map();
    ink(pic);
    plan = pic.parts
      ? planned(pic, st)
      : k == 'flat' || k == 'spline'
        ? K.plan(
            knot,
            pic.cell || 40,
            k == 'spline' && !pic.ribbon ? { ...st, w: 0.05, b: 0, g: 0, colors: [tint(inks()[0])] } : st,
          )
        : null;
    if (plan) order(plan, knot);
    pic.layers = bents(pic, st);
    if (k == 'space')
      pic.sp = P3.space(pic.strands, {
        ball: pic.ball,
        unit: pic.unit,
        lift: pic.lift,
        solid: pic.solid,
        faces: pic.faces,
        keep: true,
      });
    if (!D.own) {
      const full = clock >= D.sec;
      D.sec = Z.ins == 'draw' && plan ? round(clamp(5 + plan.total / 1700 + (pic.layers.length ? 3 : 0), 6, 18)) : 12;
      if (full) clock = D.sec;
    }
    TL = track(D.sec, phases());
    if (!playing) clock = min(clock, D.sec);
    $('stage').classList.toggle('lite', light());
    const [a, b] = pic.count;
    $('stat').textContent =
      a && (Z.ins != 'draw' || tuned())
        ? `${a} strand${a == 1 ? '' : 's'}${b ? ` · ${b} crossing${b == 1 ? '' : 's'}` : ''}${knot.less ? ' · fewer strands where it is narrow' : ''}`
        : '';
    $('err').hidden = !pic.error;
    $('err').textContent = pic.error || '';
    bar();
    ask();
  }
  const paintable = g => {
    const L = SF.split(g.strands),
      c = g.centre;
    const r = L.map((s, i) => [hypot(s.X[s.X.length >> 1] - c[0], s.Y[s.Y.length >> 1] - c[1]), i]).sort(
        (a, b) => a[0] - b[0],
      ),
      far = r[r.length - 1][0] || 1;
    const tone = ((g.by != null && sayOf(g.by)) || {}).tone || 0;
    r.forEach(([d, i], n) => {
      L[i].ci = n + tone;
      L[i].r = d / far;
    });
    return D.single ? g.strands : L;
  };
  function order(plan, knot) {
    // edges in the order in which the graph grows
    const g = knot.graph,
      seen = new Set(),
      adj = new Map(),
      ord = [];
    g.E.forEach((e, i) => {
      if (e.ghost) seen.add(i);
      else for (const v of [e.a, e.b]) (adj.get(v) || adj.set(v, []).get(v)).push(i);
    });
    for (let s = 0; s < g.E.length; s++) {
      if (seen.has(s)) continue;
      seen.add(s);
      const q = [[s, g.E[s].a]];
      for (let h = 0; h < q.length; h++) {
        const e = g.E[q[h][0]];
        ord.push(q[h]);
        for (const v of [e.a, e.b])
          if (!e.hub || v == e.a)
            for (const j of adj.get(v))
              if (!seen.has(j)) {
                seen.add(j);
                q.push([j, v]);
              }
      }
    }
    plan.order = ord;
  }
  const phases = () => {
    const s = D.steps,
      m = D.spin,
      i = Z.ins;
    if (pic.error) return [['trace', 1]];
    if (i == 'draw')
      return s && knot.graph.E.length && knot.crossings.length
        ? [
            ['shape', 0.1],
            ['graph', 0.16],
            ['cross', 0.08],
            ['trace', 0.66],
          ]
        : s && pic.bent.length
          ? [
              ['shape', 0.14],
              ['trace', 0.86],
            ]
          : [['trace', 1]];
    const t =
      i == 'weave'
        ? [
            ...(s
              ? [
                  ['graph', 0.17],
                  ['cross', 0.07],
                ]
              : []),
            ['trace', 0.4],
            ...(m && pic.turns ? [['turn', 0.36]] : []),
          ]
        : i == 'ropes'
          ? [['trace', 0.42], ...(m ? [['morph', 0.58]] : [])]
          : i == 'knots'
            ? [['trace', 0.5], ...(m && pic.turns ? [['turn', 0.5]] : [])]
            : i == 'splines'
              ? [['trace', 0.4], ...(m ? [['sweep', 0.6]] : [])]
              : [...(s ? [['grow', 0.45]] : []), ['trace', 0.55]];
    const z = t.reduce((a, p) => a + p[1], 0);
    return t.map(p => [p[0], p[1] / z]);
  };
  function track(sec, list) {
    let z = 0;
    const S = list.map(([name, f]) => ({ name, a: z * sec, b: (z += f) * sec }));
    S[S.length - 1].b = sec;
    return {
      sec,
      S,
      has: n => S.some(s => s.name == n),
      at(t) {
        const o = {
          shape: 1,
          graph: S.some(s => s.name == 'graph') ? 1 : 0,
          cross: S.some(s => s.name == 'cross') ? 1 : 0,
          trace: 0,
          turn: 0,
          morph: 0,
          sweep: 0,
          grow: S.some(s => s.name == 'grow') ? 1 : 0,
        };
        for (const s of S) o[s.name] = clamp((t - s.a) / (s.b - s.a), 0, 1);
        o.phase = t >= sec - 1e-9 ? 'done' : (S.find(s => t < s.b - 1e-9) || S[S.length - 1]).name;
        return o;
      },
    };
  }
  const eye = () =>
    D.M ||
    (Z.ins == 'weave'
      ? pic.kind == 'disc'
        ? EYE.one
        : D.geo == 'ball'
          ? EYE.ball
          : D.geo == 'torus'
            ? EYE.torus
            : D.model == 'vase'
              ? EYE.vase
              : D.model == 'eight' || D.model == 'pipe'
                ? EYE.eight
                : EYE.ball
      : EYE.knot);
  const matrix = st => {
    const M = eye(),
      u = st.phase == 'turn' ? st.turn : 0;
    if (!u) return M;
    if (pic.kind == 'space') return SF.mul(SF.move(1, TAU * u, 0), M);
    if (pic.glide) {
      const s = (2 * u) % 1;
      return SF.mul(M, pic.glide(s < 0.5 ? s : s - 1));
    }
    return SF.mul(SF.spin(pic.k, TAU * u), M);
  };
  function bandsAt(M, px, least) {
    // the weave on a flat or hyperbolic sheet, seen through M
    const key = M.flat().join() + '|' + (px || round(Math.log2(V.k * dens) * 2)),
      b = pic.now;
    if (b.key == key && b.st == stamp) return b.P;
    const R = pic.k
      ? RD
      : pic.zoom || (pic.zoom = 290 / max(...pic.strands.flatMap(s => s.pts.map(p => max(abs(p[0]), abs(p[1]))))));
    b.P = P3.sheet(pic.strands, M, { k: pic.k, R, unit: pic.unit, st: style(), px: px || V.k * dens, least });
    b.key = key;
    b.st = stamp;
    return b.P;
  }
  const reveal = (P, u) => {
    if (u >= 1) return null;
    const n = P.strands.length;
    if (D.tog || n < 19) return P3.spread(P, u, D.tog);
    const d = 0.3;
    return P.strands.map(
      (s, i) => s.len * clamp((u - (1 - d) * (s.r != null ? s.r : (s.ci == null ? i : s.ci) / n)) / d, 0, 1),
    );
  }; // many bands: from the middle outwards, several at a time
  function moved(st) {
    // the flat picture at this moment of a motion
    const kind = st.phase == 'morph' ? 'morph' : st.phase == 'sweep' ? 'sweep' : st.phase == 'grow' ? 'grow' : null,
      u = kind ? st[kind] : 0;
    if (!kind || (kind != 'grow' && !u)) return { plan, knot, pic };
    if (kind == 'grow') {
      const n = pic.g.steps.length,
        i = min(n, floor(u * (n + 0.999)));
      const key = 'g' + i;
      if (!pic.now.has(key)) {
        const k = K.weave({ cell: 40, objects: [pic.g.object], walls: pic.g.steps.slice(0, i).flatMap(s => s.walls) });
        pic.now.set(key, { knot: k, plan: K.plan(k, 40, style()), pic, i });
      }
      return pic.now.get(key);
    }
    const key = kind + u.toFixed(5);
    if (pic.now.key2 != key || pic.now.st2 != stamp) {
      const q = kind == 'morph' ? { knot: pic.morph(u) } : pic.sweep(u);
      pic.now.key2 = key;
      pic.now.st2 = stamp;
      pic.now.m = {
        knot: q.knot,
        plan: K.plan(
          q.knot,
          pic.cell,
          kind == 'sweep' && !pic.ribbon ? { ...style(), w: 0.05, b: 0, g: 0, colors: [tint(inks()[0])] } : style(),
          pic.thin || undefined,
        ),
        pic: kind == 'sweep' ? { ...pic, ...q } : pic,
      };
    }
    return pic.now.m;
  }
  function ready() {
    // before a motion plays: one ribbon width and one frame that suit all of it
    if (pic.wide || pic.error || !(TL.has('morph') || TL.has('sweep'))) return;
    const st = style();
    let t = 1,
      b = [Infinity, Infinity, -Infinity, -Infinity];
    const add = c => {
      b = [min(b[0], c[0]), min(b[1], c[1]), max(b[2], c[2]), max(b[3], c[3])];
    };
    for (let i = 0; i < 8; i++) {
      const q = TL.has('morph') ? { knot: i ? pic.morph(i / 8) : knot } : i ? pic.sweep(i / 8) : pic;
      if (TL.has('morph')) {
        t = min(t, K.thinner(q.knot, pic.cell, st));
      }
      const e = pic.cell * (st.w / 2 + st.b) + 2;
      for (const s of q.knot.strands) for (const p of s.pts) add([p[0] - e, p[1] - e, p[0] + e, p[1] + e]);
      if (q.path && D.comb) for (const p of comb(q)) add([p[2], p[3], p[2], p[3]]);
    }
    if (TL.has('morph')) {
      pic.thin = t = max(t, 0.74 * K.thinner(knot, pic.cell, st));
      plan = K.plan(knot, pic.cell, st, t);
      order(plan, knot);
      stamp++;
    }
    pic.wide = b;
  }
  const comb = q => {
    const z = D.len * 240;
    return q.path.map(v => [v.p[0], v.p[1], v.p[0] + sin(v.h) * v.k * z, v.p[1] - cos(v.h) * v.k * z]);
  };
  function box() {
    // what has to fit in the picture
    if (pic.kind == 'chart') return craft.box();
    if (pic.wide) return pic.wide;
    if (pic.kind == 'disc') {
      if (pic.k) return [-RD - 3, -RD - 3, RD + 3, RD + 3];
      return bandsAt(eye()).box;
    }
    if (pic.kind == 'space') {
      const r =
        pic.rad ||
        (pic.rad =
          max(0.2, ...pic.strands.flatMap(s => s.pts.filter((_, i) => i % 3 == 0).map(p => hypot(p[0], p[1], p[2])))) *
            RS *
            1.07 +
          (RS * pic.unit * D.look.w) / 160);
      return [-r, -r, r, r];
    }
    let b = plan && plan.strands.length ? plan.box.slice() : [Infinity, Infinity, -Infinity, -Infinity];
    const add = c => {
      b = [min(b[0], c[0]), min(b[1], c[1]), max(b[2], c[2]), max(b[3], c[3])];
    };
    for (const l of pic.layers || []) add(l.box);
    if (pic.path && D.comb) for (const p of comb(pic)) add([p[2], p[3], p[2], p[3]]);
    if (pic.kind == 'spline') for (const p of pic.pts) add([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8]);
    return b[0] < Infinity && b[2] - b[0] > 1 ? b : [-300, -260, 300, 260];
  }

  /* ---------- one picture of the animation, used on screen and in every export ---------- */
  function scene(c, lay, w, h, k, x, y, st, o) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    if (o.bg) {
      c.fillStyle = o.bg;
      c.fillRect(0, 0, w, h);
      paper(c, w, h, k, x, y);
    }
    if (pic.error) return;
    c.setTransform(k, 0, 0, k, x, y);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const done = st.phase == 'done',
      past = done || st.trace >= 1,
      fade = past ? 0 : 1 - clamp((st.trace - 0.93) / 0.07, 0, 1),
      guide = o.show && past ? 0.75 : fade,
      h1 = hot(),
      M = pic.kind == 'disc' || pic.kind == 'space' ? matrix(st) : null,
      now = pic.kind == 'flat' || pic.kind == 'spline' ? moved(st) : null;
    if (pic.kind == 'disc' && pic.rim) {
      c.strokeStyle = light() ? '#14242b' : tint(inks()[0]);
      c.globalAlpha = 0.55;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, 0, RD, 0, TAU);
      c.stroke();
      c.globalAlpha = 1;
    }
    if (M) tiles(c, st, M, guide, h1);
    else if (st.phase != 'morph' && st.phase != 'sweep' && st.phase != 'grow') guides(c, st, guide, fade, h1, o);
    const u = st.phase == 'grow' ? 1 : st.trace;
    if (u > 0) {
      // the strands, over and under
      const key = [
        w,
        h,
        k,
        x,
        y,
        u,
        D.tog,
        stamp,
        st.phase == 'morph' || st.phase == 'sweep' ? st[st.phase] : 0,
        st.phase == 'grow' ? now.i : '',
        M
          ? M.flat()
              .map(v => v.toFixed(7))
              .join()
          : '',
      ].join();
      let tips = [];
      if (lay.key != key) {
        if (lay.width != w || lay.height != h) {
          lay.width = w;
          lay.height = h;
        }
        const l = lay.getContext('2d');
        l.setTransform(1, 0, 0, 1, 0, 0);
        l.globalCompositeOperation = 'source-over';
        l.clearRect(0, 0, w, h);
        l.setTransform(k, 0, 0, k, x, y);
        if (now) {
          for (const b of pic.layers) seen_(l, b, () => P3.paintBands(l, b, reveal(b, u), k));
          if (now.plan.strands.length) K.paint(l, now.plan, u >= 1 ? null : K.progress(now.plan, u, D.tog));
        } else if (pic.kind == 'disc') {
          const b = bandsAt(M, o.fine && 5);
          P3.paintBands(l, b, reveal(b, u), k);
        } else {
          const q = P3.view(pic.sp, M, style(), RS, reveal(pic.sp, u), { bg: D.gr });
          P3.paintSpace(l, q);
        }
        lay.key = key;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = st.phase == 'grow' ? 0.85 : 1;
      c.drawImage(lay, 0, 0);
      c.globalAlpha = 1;
      c.setTransform(k, 0, 0, k, x, y);
      if (u < 1 && now && now.plan.strands.length) {
        const pr = K.progress(now.plan, u, D.tog);
        now.plan.strands.forEach((s, i) => {
          const p = pr[i];
          if (p > 0 && p < s.len && (!s.seen || (p > s.seen[0] && p < s.seen[1])))
            tips.push([...s.track.at(p), max(s.W * 0.5 + s.B, pic.cell * 0.1)]);
        });
      }
      for (const [tx, ty, r] of tips.slice(0, 40)) {
        c.fillStyle = h1;
        c.strokeStyle = o.bg && light() ? '#fff' : '#2b0d06';
        c.lineWidth = r * 0.35;
        c.beginPath();
        c.arc(tx, ty, r * 1.15, 0, TAU);
        c.fill();
        c.stroke();
      }
    }
    if (over && o.hand && past) {
      // what is in the hand lies on top, woven by itself
      const l2 = over.lay;
      if (over.at != over.n || over.k != k || over.x != x || over.y != y || l2.width != w || l2.height != h) {
        if (l2.width != w || l2.height != h) {
          l2.width = w;
          l2.height = h;
        }
        const l = l2.getContext('2d');
        l.setTransform(1, 0, 0, 1, 0, 0);
        l.globalCompositeOperation = 'source-over';
        l.clearRect(0, 0, w, h);
        l.setTransform(k, 0, 0, k, x, y);
        for (const b of over.layers) P3.paintBands(l, b, null, k);
        if (over.plan.strands.length) K.paint(l, over.plan, null);
        Object.assign(over, { at: over.n, k, x, y });
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = over.alpha == null ? 1 : over.alpha;
      c.drawImage(l2, 0, 0);
      c.globalAlpha = 1;
      c.setTransform(k, 0, 0, k, x, y);
    }
    if (pic.kind == 'spline' && D.comb) {
      const q = now.pic,
        C = comb(q),
        n = C.length,
        m = u >= 1 ? n : max(1, round(n * u));
      c.strokeStyle = h1;
      c.lineWidth = 1.1;
      c.globalAlpha = 0.5;
      c.beginPath();
      for (let i = 0; i < m; i += 2) {
        c.moveTo(C[i][0], C[i][1]);
        c.lineTo(C[i][2], C[i][3]);
      }
      c.stroke();
      c.globalAlpha = 1;
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < m; i++) c.lineTo(C[i][2], C[i][3]);
      if (m == n && q.closed) c.closePath();
      c.stroke();
    }
    if (st.phase == 'grow') {
      c.strokeStyle = h1;
      c.lineWidth = 7;
      c.lineCap = 'round';
      const n = pic.g.steps.length,
        at = st.grow * (n + 0.999),
        i = min(n, floor(at));
      pic.g.steps.slice(0, i).forEach((s, j) => {
        c.globalAlpha = j == i - 1 ? 1 : 0.32;
        const p = j == i - 1 ? clamp((at - i) * 3, 0, 1) : 1;
        c.beginPath();
        for (const z of s.walls) {
          c.moveTo(z.a[0], z.a[1]);
          c.lineTo(z.a[0] + (z.b[0] - z.a[0]) * p, z.a[1] + (z.b[1] - z.a[1]) * p);
        }
        c.stroke();
      });
      c.globalAlpha = 1;
    }
  }
  const shapesOf = (c, L) => {
    c.beginPath();
    for (const Q of L) {
      Q.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.closePath();
    }
    c.fill();
  };
  let paved = { key: '' };
  function paper(c, w, h, k, x, y) {
    // the print on the ground lies on the page: it moves and grows with the drawing
    const g = PR.paper(D.gp);
    if (!g) return;
    const { T, L } = PR.tile(g.p),
      n = clamp(round(T * k), 6, 1500),
      key = D.gp + n;
    if (paved.key != key) {
      const t = document.createElement('canvas');
      t.width = t.height = n;
      const z = t.getContext('2d');
      z.scale(n / T, n / T);
      z.fillStyle = g.c;
      shapesOf(z, L);
      paved = { key, t };
    }
    const p = c.createPattern(paved.t, 'repeat'),
      f = (T * k) / n;
    p.setTransform(new DOMMatrix([f, 0, 0, f, x, y]));
    c.fillStyle = p;
    c.fillRect(0, 0, w, h);
  }
  const papered = (s, B, bg) => {
    // the same in an SVG, right after its ground
    const g = bg && PR.paper(D.gp);
    if (!g) return s;
    const { T, L } = PR.tile(g.p),
      n = v => round(v * 100) / 100,
      at = s.indexOf('/>', s.indexOf(`fill="${bg}"`)) + 2;
    return (
      s.slice(0, at) +
      `<defs><pattern id="paper" width="${T}" height="${T}" patternUnits="userSpaceOnUse"><path fill="${g.c}" d="${L.map(Q => 'M' + Q.map(q => n(q[0]) + ' ' + n(q[1])).join('L') + 'Z').join('')}"/></pattern></defs><rect x="${n(B[0])}" y="${n(B[1])}" width="${n(B[2] - B[0])}" height="${n(B[3] - B[1])}" fill="url(#paper)"/>` +
      s.slice(at)
    );
  };
  function guides(c, st, guide, fade, h1, o) {
    // what was drawn, the graph over it, and a crossing on every edge
    const g = knot.graph,
      z = pic.cell,
      told = TL.has('shape'),
      past = st.phase == 'done';
    if (!past && told && knot.lines) {
      c.globalAlpha = fade * (1 - 0.72 * st.graph) * (st.trace ? 0.7 : 1);
      c.strokeStyle = o.bg && light() ? '#14242b' : '#f3e7c9';
      c.lineWidth = z * 0.11;
      const L = knot.lines,
        n = L.length;
      L.forEach(({ P, hole }, i) => {
        const p = clamp(st.shape * (1 + (n - 1) * 0.3) - i * 0.3, 0, 1);
        if (p <= 0) return;
        const m = max(2, round(P.length * p));
        c.setLineDash(hole ? [z * 0.3, z * 0.25] : []);
        c.beginPath();
        for (let j = 0; j < m && j < P.length; j++) c.lineTo(P[j][0], P[j][1]);
        c.stroke();
      });
      c.setLineDash([]);
    }
    const G = past ? 1 : st.graph;
    if (guide > 0 && (TL.has('graph') || o.show) && G > 0 && g.E.length) {
      c.globalAlpha = guide * (st.trace && !past ? 0.55 : 0.95);
      c.strokeStyle = h1;
      c.lineWidth = z * 0.045;
      c.beginPath();
      const n = plan.order.length,
        lead = max(6, n * 0.12),
        q = G * (n + lead);
      for (let i = 0; i < n && i < q; i++) {
        const [id, v0] = plan.order[i],
          e = g.E[id],
          back = !e.hub && v0 == e.b,
          a = g.V[back ? e.b : e.a],
          b = e.hub ? [2 * e.m[0] - a[0], 2 * e.m[1] - a[1]] : g.V[back ? e.a : e.b],
          p = clamp((q - i) / lead, 0, 1);
        c.moveTo(a[0], a[1]);
        const m = e.m,
          far = max(0, 2 * p - 1),
          near = min(1, 2 * p);
        c.lineTo(a[0] + (m[0] - a[0]) * near, a[1] + (m[1] - a[1]) * near);
        if (far) c.lineTo(m[0] + (b[0] - m[0]) * far, m[1] + (b[1] - m[1]) * far);
      }
      c.stroke();
      const X = past ? 1 : st.cross;
      if (X > 0) {
        c.fillStyle = h1;
        c.beginPath();
        const C = knot.crossings,
          m = C.length,
          l2 = max(4, m * 0.3);
        C.forEach((p, i) => {
          const r = clamp((X * (m + l2) - i) / l2, 0, 1);
          if (r > 0) {
            const R = z * 0.1 * (r < 0.7 ? (r / 0.7) * 1.35 : 1.35 - ((r - 0.7) / 0.3) * 0.35);
            c.moveTo(p.p[0] + R, p.p[1]);
            c.arc(p.p[0], p.p[1], R, 0, TAU);
          }
        });
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  const spot = (M, p) => {
    const v = SF.apply(M, p);
    if (pic.kind == 'space') {
      const f = 4.6 / (4.6 - v[2]);
      return [RS * v[0] * f, RS * v[1] * f, v[2]];
    }
    const f = pic.k ? RD / (1 + v[2]) : pic.zoom || 1;
    return [v[0] * f, v[1] * f, 1];
  };
  function tiles(c, st, M, guide, h1) {
    // the tiling of the surface, tile edges first, then a crossing on every edge
    const G = st.phase == 'done' || st.trace >= 1 ? 1 : st.graph;
    if (!pic.w || guide <= 0 || G <= 0) return;
    if (pic.kind == 'disc' && !pic.k) bandsAt(M);
    const V_ = pic.mesh.V,
      E = pic.w.E,
      n = E.length,
      ord =
        pic.ord ||
        (pic.ord = E.map((e, i) => [pic.kind == 'space' ? -e.m[2] : hypot(e.m[0], e.m[1]), i])
          .sort((a, b) => a[0] - b[0])
          .map(v => v[1])),
      lead = max(6, n * 0.15),
      q = G * (n + lead),
      big = clamp(26 / Math.sqrt(n / 60), 2.5, 13);
    c.strokeStyle = h1;
    c.globalAlpha = guide * (st.trace && st.trace < 1 ? 0.55 : 0.9);
    c.lineWidth = pic.kind == 'space' ? 2 : clamp(60 / Math.sqrt(n), 1, 3);
    c.beginPath();
    for (let i = 0; i < n && i < q; i++) {
      const e = E[ord[i]],
        p = clamp((q - i) / lead, 0, 1),
        a = V_[e.a],
        b = V_[e.b],
        k = pic.mesh.k;
      let on = false;
      for (let t = 0; t <= 5; t++) {
        const z = (t / 5) * p,
          v = SF.fix(k == 2 ? 2 : k, [a[0] + (b[0] - a[0]) * z, a[1] + (b[1] - a[1]) * z, a[2] + (b[2] - a[2]) * z]),
          s = spot(M, v);
        if (pic.kind == 'space' && s[2] < -0.15) {
          on = false;
          continue;
        }
        on ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]);
        on = true;
      }
    }
    c.stroke();
    const X = st.phase == 'done' || st.trace >= 1 ? 1 : st.cross;
    if (X > 0) {
      c.fillStyle = h1;
      c.beginPath();
      const l2 = max(4, n * 0.3);
      ord.forEach((j, i) => {
        const e = E[j];
        if (e.s || e.t < 0) return;
        const r = clamp((X * (n + l2) - i) / l2, 0, 1);
        if (r <= 0) return;
        const s = spot(M, e.m);
        if (pic.kind == 'space' && s[2] < 0) return;
        const f = pic.kind == 'disc' && pic.k ? 2 / (1 + SF.apply(M, e.m)[2]) : 1,
          R = big * r * f;
        if (R < 0.4) return;
        c.moveTo(s[0] + R, s[1]);
        c.arc(s[0], s[1], R, 0, TAU);
      });
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /* ---------- screen ---------- */
  let want = false;
  const ask = () => {
    if (!want) {
      want = true;
      requestAnimationFrame(tick);
    }
  };
  let dens = devicePixelRatio || 1,
    crisp = 1,
    before = 0,
    times = []; // a moving picture is drawn more coarsely when the device cannot keep up, and sharply again when it rests
  function tick(t) {
    want = false;
    if (Z.ins == 'chart') {
      craft.tick();
      tip();
      return;
    }
    if (demo) ghost(t);
    if (playing) {
      clock += min(0.1, (t - last) / 1000);
      last = t;
      if (clock >= D.sec) {
        if (!U.loop) {
          clock = D.sec;
          playing = false;
          bar();
        } else if (clock > D.sec + (TL.S.length > 1 && /turn|morph|sweep/.test(TL.S[TL.S.length - 1].name) ? 0 : 1.2))
          clock = TL.S.length > 1 && /turn|morph|sweep/.test(TL.S[TL.S.length - 1].name) ? TL.S[TL.S.length - 1].a : 0;
      }
      ask();
    } // a loop goes round and round the motion itself
    if (!W || !TL) return;
    const st = TL.at(min(clock, D.sec)),
      full = devicePixelRatio || 1,
      moves = playing || !!(act && (act.spin || act.pan) && act.moved) || !!pinch,
      d = moves ? max(min(full, 1), full * crisp) : full,
      a = performance.now();
    if (cv.width != round(W * d) || cv.height != round(H * d)) {
      cv.width = round(W * d);
      cv.height = round(H * d);
    }
    dens = d;
    scene(cx, layer, cv.width, cv.height, V.k * d, V.x * d, V.y * d, st, {
      bg: D.gr,
      show: U.show || (Z.ins == 'draw' && U.tool == 'flip'),
      hand: true,
    });
    overlay(d);
    if (moves) {
      const cost = max(performance.now() - a, before ? min(400, t - before) : 0);
      if (times.push(cost) > (cost > 120 ? 2 : 6)) {
        const l = times.slice(1).sort((a, b) => a - b);
        if (l[l.length >> 1] > 42 && full * crisp > 1) crisp *= 0.6;
        times = [];
      }
      before = t;
    } else {
      before = 0;
      times = [];
    }
    $('scrub').value = min(1000, (clock / D.sec) * 1000);
    const cur = st.phase == 'done' ? '' : st.phase;
    if ($('segs').dataset.on != cur) {
      $('segs').dataset.on = cur;
      [...$('segs').children].forEach(b => (b.className = b.dataset.p == cur ? 'on' : ''));
    }
    hint(st);
  }
  const TOLD = {
    graph: { weave: 'The surface is cut into equal tiles.' },
    turn: () =>
      pic.kind == 'space'
        ? 'Once round.'
        : pic.glide
          ? 'Travelling along one band. The pattern repeats for ever, so the end of the clip is its beginning.'
          : 'One full turn.',
    morph: () =>
      D.kind == 'rosette'
        ? 'The small wheels turn. The symmetry stays, because no speed has changed.'
        : 'The waves swell and shrink. The symmetry stays, because no new wave is added.',
    sweep: () => 'α goes up and down. The points stay where they are.',
    grow: st => {
      const n = pic.g.steps.length,
        i = min(n, floor(st.grow * (n + 0.999)));
      return i ? `Rule ${i}: ${pic.g.steps[i - 1].text}` : 'Start: one empty panel, P.';
    },
  };
  const hint = st => {
    let t;
    if (st.phase != 'done') {
      if (Z.ins == 'draw' && !film) return;
      const s = TOLD[st.phase];
      t = typeof s == 'function' ? s(st) : (s && s[Z.ins]) || STEP[st.phase][1];
    } else if (Z.ins == 'draw') return tip();
    else t = INS[Z.ins].hint(D);
    told = t;
    if ($('hint').textContent != t) $('hint').textContent = t;
    $('hint').classList.remove('gone');
  };
  const named = () => {
      const n = (ST.LIST.find(l => l[0] == U.stamp) || ST.LIST[0])[1].toLowerCase();
      return (/^[aeiou]/.test(n) ? 'an ' : 'a ') + n;
    },
    TIP = {
      pick: () => 'Tap a shape to select it, or drag a box round several.',
      draw: () =>
        U.mode == 'line'
          ? 'Drag to draw. Tap a shape to select it.'
          : U.mode == 'hole'
            ? 'Draw round what should be cut out.'
            : 'Draw round something to fill it, or paint with one stroke.',
      stamp: () => `Tap a shape in the list, or drag here to draw ${named()}.`,
      erase: () => 'Rub over whatever has to go.',
      dots: () => 'Tap to place points. Tap the first one again to close the shape, or the last one to finish.',
      flip: () => 'Tap a crossing to open it. Tap again to open it the other way, and once more to close it.',
    };
  let told = '',
    fading = 0;
  function tip() {
    // one line about what a hand can do now; it leaves by itself
    const t =
      Z.ins == 'chart'
        ? craft.tip()
        : nodes
          ? 'Drag a point, or press on the line to pull out a new one. Tap a point twice to remove it.'
          : sel
            ? 'Drag to move. The corners delete, copy, size and turn.'
            : D.o.length || !/draw|stamp/.test(U.tool)
              ? (TIP[U.tool] || TIP.draw)()
              : '';
    const h = $('hint');
    if (t == told && t == h.textContent) return;
    told = t;
    h.textContent = t;
    h.classList.remove('gone');
    clearTimeout(fading);
    fading = setTimeout(() => h.classList.add('gone'), 6000);
  }
  const brush = () => (U.mode == 'line' ? 'n' + U.n : U.mode == 'hole' ? 'hole' : U.pat),
    cellOf = () => U.cell || D.cell,
    radius = () => U.wide * cellOf(),
    rubber = () => 0.62 * cellOf(),
    girth = o =>
      o.mode != 'line'
        ? o.r || (o == U ? radius() : U.wide * sizeOf(o))
        : (o.n < 2 ? D.look.w / 200 : o.n / 4) * (o == U ? cellOf() : sizeOf(o));
  let near = null,
    sizing = 0; // near: where the eraser hovers
  /* the frame round the selected shape stands a little way off, so that its handles do not cover what they change */
  let fat = matchMedia('(pointer:coarse)').matches ? 1.45 : 1; // handles are bigger under a finger
  const frameOf = o => {
    const b = boxOf(o),
      e = (o.mode == 'line' ? (o.n == 1 ? 0.2 : o.n / 4 + 0.1) : 0.14) * sizeOf(o) + (7 * fat) / V.k;
    return [b[0] - e, b[1] - e, b[2] + e, b[3] + e];
  };
  const frame = () => {
    if (!sel) return null;
    let b = around(chosen(), frameOf);
    const least = (66 * fat) / V.k,
      x = max(0, least - b[2] + b[0]) / 2,
      y = max(0, least - b[3] + b[1]) / 2;
    return [b[0] - x, b[1] - y, b[2] + x, b[3] + y];
  }; // never so small that its buttons touch one another
  const grips = (b = frame()) => {
    if (!b) return [];
    const x = (b[0] + b[2]) / 2,
      y = (b[1] + b[3]) / 2,
      tall = (b[3] - b[1]) * V.k > 124 * fat,
      wide = (b[2] - b[0]) * V.k > 124 * fat;
    return [
      [b[0], b[1], 0, 0],
      [b[2], b[1], 0, 0],
      [b[2], b[3], 1, 1],
      [b[0], b[3], 2, 2],
      [x, b[1], 0, 1, !wide],
      [b[2], y, 1, 0, !tall],
      [x, b[3], 0, 1, !wide],
      [b[0], y, 1, 0, !tall],
    ];
  }; // corners: delete, copy, size, turn; sides, left out on small shapes
  const chosen = () => (sel ? [sel, ...also] : []),
    around = (L, f) => L.map(f).reduce((a, b) => [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]),
    room = () => boxOfAll(chosen()),
    boxOfAll = L => around(L, boxOf);
  const BADGE = 14,
    grab = (p, big) => {
      const g = grips();
      let b = -1,
        d = Infinity;
      g.forEach((v, i) => {
        const q = v[4] ? Infinity : hypot(v[0] - p[0], v[1] - p[1]) * V.k - (i < 4 ? BADGE * fat + 5 : 13 * big);
        if (q < 0 && q < d) {
          d = q;
          b = i;
        }
      });
      return b;
    };
  const nearest = (L, p, d) => {
    let b = -1;
    L.forEach((v, i) => {
      const q = v[4] ? Infinity : hypot(v[0] - p[0], v[1] - p[1]) * V.k;
      if (q < d) {
        d = q;
        b = i;
      }
    });
    return b;
  };
  function overlay(d) {
    const c = cx,
      k = V.k;
    c.setTransform(k * d, 0, 0, k * d, V.x * d, V.y * d);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const h1 = hot(),
      pale = light() ? '#14242b' : '#fff',
      dot_ = (p, r, f, s) => {
        c.beginPath();
        c.arc(p[0], p[1], r / k, 0, TAU);
        if (f) {
          c.fillStyle = f;
          c.fill();
        }
        if (s) {
          c.strokeStyle = s;
          c.lineWidth = 2 / k;
          c.stroke();
        }
      },
      trace = (P, w, shut) => {
        c.lineWidth = w / k;
        c.beginPath();
        P.forEach(p => c.lineTo(p[0], p[1]));
        if (shut) c.closePath();
        c.stroke();
      };
    if (hover && !playing) dot_(hover, 13, null, pale);
    if (Z.ins == 'splines') {
      if (act && act.raw) {
        c.strokeStyle = h1;
        trace(act.raw, 2.5);
      }
      if (!playing && clock >= D.sec && !(act && act.raw))
        D.pts.forEach((p, i) => dot_(p, act && act.pt == i ? 9 : 6.5, '#fff', h1));
      return;
    }
    if (Z.ins != 'draw' || film) return;
    if (act && act.raw && !act.tidy) {
      c.strokeStyle = h1;
      trace(act.raw.slice(max(0, (act.seen || 1) - 1)), 2.5);
    } // the woven stroke may lag behind a quick hand
    if ((sel || U.mode == 'hole') && !playing) {
      c.strokeStyle = pale;
      c.globalAlpha = 0.7;
      c.setLineDash([6 / k, 5 / k]);
      for (const o of D.o)
        if (o.mode == 'hole') for (const q of SH.copies(o, sizeOf(o))) for (const l of SH.rims(q)) trace(l, 1.5, true);
      c.setLineDash([]);
      c.globalAlpha = 1;
    } // openings are only seen by what they cut
    const S = sel || U;
    if ((sel || /draw|stamp|dots/.test(U.tool)) && (S.sym > 1 || S.mir) && !playing) {
      c.globalAlpha = 0.4;
      c.strokeStyle = h1;
      c.lineWidth = 1 / k;
      c.setLineDash([5 / k, 6 / k]);
      c.beginPath();
      const n = S.sym,
        m = S.mir ? 2 * n : n;
      for (let i = 0; i < m; i++) {
        const a = -Math.PI / 2 + (i * TAU) / m;
        c.moveTo(0, 0);
        c.lineTo(3000 * cos(a), 3000 * sin(a));
      }
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    if (act && act.kind == 'dots') {
      c.strokeStyle = h1;
      trace([...act.pts, ...(act.at ? [act.at] : [])], 2);
      act.pts.forEach((p, i) => dot_(p, i ? 5 : 8, i ? h1 : '#fff', h1));
    }
    if (act && act.rub) {
      const r = rubber();
      c.strokeStyle = D.gr;
      for (const P of act.ways) trace(P.length > 1 ? P : [P[0], P[0]], 2 * r * k);
    }
    if (U.tool == 'erase' && !sel && ((act && act.rub) || near)) {
      const p = act && act.rub ? act.rub[act.rub.length - 1] : near;
      dot_(p, rubber() * k, null, pale);
    }
    if (demo && demo.tip) {
      dot_(demo.tip, 13, null, pale);
      dot_(demo.tip, 5, pale);
    }
    if (performance.now() < sizing) {
      const p = [(W / 2 - V.x) / k, (H / 2 - V.y) / k],
        r = (sel ? girth(sel) : U.tool == 'erase' ? rubber() : girth(U)) * k;
      c.globalAlpha = 0.9;
      c.beginPath();
      c.arc(p[0], p[1], r / k, 0, TAU);
      c.fillStyle = light() ? '#14242b' : '#f3e7c9';
      c.fill();
      c.strokeStyle = h1;
      c.lineWidth = 3 / k;
      c.stroke();
      c.globalAlpha = 1;
      setTimeout(ask, 120);
    }
    if (act && act.box) {
      const [a, b] = [act.a, act.b];
      c.strokeStyle = h1;
      c.lineWidth = 1.5 / k;
      c.setLineDash([6 / k, 5 / k]);
      c.strokeRect(min(a[0], b[0]), min(a[1], b[1]), abs(a[0] - b[0]), abs(a[1] - b[1]));
      c.setLineDash([]);
      c.globalAlpha = 0.12;
      c.fillStyle = h1;
      c.fillRect(min(a[0], b[0]), min(a[1], b[1]), abs(a[0] - b[0]), abs(a[1] - b[1]));
      c.globalAlpha = 1;
    }
    if (sel && !playing && !(act && act.draw)) {
      c.strokeStyle = h1;
      const b = frame();
      if (nodes) {
        if (sel.mode != 'graph') {
          const q = K.outline({ ...sel, closed: SH.shut(sel) });
          trace(q, 1.5, SH.shut(sel));
        }
        sel.pts.forEach((p, i) => {
          const r = (i == dot ? 8 : 6) * fat;
          if (p[2]) {
            c.fillStyle = i == dot ? h1 : '#fff';
            c.strokeStyle = i == dot ? '#fff' : h1;
            c.lineWidth = 2 / k;
            c.beginPath();
            c.rect(p[0] - (r * 0.88) / k, p[1] - (r * 0.88) / k, (1.76 * r) / k, (1.76 * r) / k);
            c.fill();
            c.stroke();
          } else dot_(p, r, i == dot ? h1 : '#fff', i == dot ? '#fff' : h1);
        });
      } else {
        c.lineWidth = 1.5 / k;
        if (also.length) {
          c.globalAlpha = 0.55;
          for (const o of chosen()) {
            const q = frameOf(o);
            c.strokeRect(q[0], q[1], q[2] - q[0], q[3] - q[1]);
          }
          c.globalAlpha = 1;
        }
        c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        badges(c, grips(b), k, d);
      }
      if (act && act.snap) {
        c.strokeStyle = pale;
        c.lineWidth = 1 / k;
        c.setLineDash([3 / k, 4 / k]);
        c.beginPath();
        const [X, Y] = act.snap;
        if (X != null) {
          c.moveTo(X, -4000);
          c.lineTo(X, 4000);
        }
        if (Y != null) {
          c.moveTo(-4000, Y);
          c.lineTo(4000, Y);
        }
        c.stroke();
        c.setLineDash([]);
      }
    }
  }
  const MARKS = [
    'M6 7.500h12M10 7.500V5h4v2.500M7.500 7.500 8.300 19h7.400l.800-11.500',
    'M9.500 9.500H19V19H9.500zM6.500 14.500H5V5h9.500v1.500',
    'M14 6h4v4M18 6 6 18M10 18H6v-4',
    'M18 8.500A7 7 0 1 0 19 13M18.500 4.500v4.200h-4.200',
  ].map(d => new Path2D(d));
  function badges(c, g, k, d) {
    // the corners say what they do
    g.forEach((q, i) => {
      if (q[4]) return;
      const r = (i < 4 ? BADGE : 5.5) * fat;
      c.beginPath();
      c.arc(q[0], q[1], r / k, 0, TAU);
      c.fillStyle = i ? '#fff' : '#c8371b';
      c.fill();
      c.strokeStyle = i ? '#14242b' : '#fff';
      c.lineWidth = 1.5 / k;
      c.stroke();
      if (i > 3) return;
      c.save();
      c.translate(q[0], q[1]);
      const z = (1.5 * r) / 24 / k;
      c.scale(i == 2 ? -z : z, z);
      c.translate(-12, -12);
      c.lineWidth = 2;
      c.stroke(MARKS[i]);
      c.restore();
    });
  }
  let snug = null;
  const snugly = () => snug && V.k == snug.k && V.x == snug.x && V.y == snug.y; // whether the page still stands as it was fitted
  function fit() {
    if (!W) return;
    glide++;
    const b = box(),
      c = Z.ins == 'chart',
      p = c ? 0 : min(W, H) * 0.07 + 8,
      e = c ? 34 : p,
      t = c ? 46 : 10,
      u = c ? 64 : 10;
    V.k = clamp(min((W - 2 * e) / (b[2] - b[0]), (H - t - u - 2 * p) / (b[3] - b[1])), 0.08, 3);
    V.x = W / 2 - ((b[0] + b[2]) / 2) * V.k;
    V.y = t + (H - t - u) / 2 - ((b[1] + b[3]) / 2) * V.k;
    /* a chart leaves room for the buttons under it */ snug = { ...V };
    ask();
  }
  const zoom = (f, x = W / 2, y = H / 2) => {
    const k = clamp(V.k * f, 0.06, 8);
    V.x = x - ((x - V.x) * k) / V.k;
    V.y = y - ((y - V.y) * k) / V.k;
    V.k = k;
    ask();
  };

  /* ---------- playback ---------- */
  const ICON = { play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14' };
  function bar() {
    $('play').innerHTML =
      `<svg class="i" viewBox="0 0 24 24"><path d="${playing ? ICON.pause : ICON.play}"${playing ? '' : ' fill="currentColor"'}/></svg>`;
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('loop').setAttribute('aria-pressed', U.loop);
    if (TL) {
      const k = Z.ins + TL.S.map(s => s.name + (s.b - s.a)).join(),
        named = s => (s.name == 'graph' && Z.ins == 'weave' ? 'Tiles' : STEP[s.name][0]);
      if ($('segs').dataset.k != k) {
        $('segs').dataset.k = k;
        $('segs').innerHTML = TL.S.map(
          (s, i) =>
            `<button type="button" data-p="${s.name}" data-t="${s.a}" style="flex:${(s.b - s.a) / D.sec} 1 0;min-width:${(s.b - s.a) / D.sec < 0.1 ? 26 : 44}px" title="${named(s)}">${TL.S.length > 1 ? i + 1 : ''}<span${(s.b - s.a) / D.sec < 0.1 ? ' hidden' : ''}> ${named(s)}</span></button>`,
        ).join('');
      }
    }
  }
  const play = from => {
      if (pic.error || !pic.count[0]) return;
      ready();
      if (from != null) clock = from;
      else if (clock >= D.sec) clock = 0;
      playing = true;
      last = performance.now();
      bar();
      ask();
    },
    stop = () => {
      playing = false;
      bar();
      ask();
    },
    done = () => {
      playing = false;
      clock = D.sec;
      bar();
      ask();
    };

  /* ---------- drawing with a finger or a mouse ---------- */
  const tones = () => D.o.reduce((m, o) => max(m, o.tone == null ? -1 : o.tone), -1) + 1; // every stroke starts with the next colour of the page, and keeps it
  const woven_ = o => ({ mot: o.mot || U.mot, ...(o.once ? { once: true } : {}), ...(o.hold ? { hold: true } : {}) });
  function make(kind, pts, closed) {
    // what the brush leaves: a line, a filled loop, or a band as wide as the brush
    const o = {
      id: nid++,
      kind,
      mode: U.mode,
      n: U.n,
      pat: U.pat,
      lay: U.lay,
      order: U.order,
      pq: U.pq,
      closed: !!closed,
      pts,
      sym: U.sym,
      mir: U.mir,
      cell: U.cell,
      col: U.col,
      ang: U.ang,
      rot: U.rot,
      fit: true,
      tone: tones(),
      ...(U.mode == 'area' && U.pat == 'motif' ? { ...woven_(U), cell: 0 } : {}),
    };
    if (kind == 'stamp') {
      o.solo = true;
      if (!U.cell && (o.mode == 'line' || !STAR[o.pat])) {
        const b = around([o], q =>
          q.pts.reduce(
            (b, p) => [min(b[0], p[0]), min(b[1], p[1]), max(b[2], p[0]), max(b[3], p[1])],
            [Infinity, Infinity, -Infinity, -Infinity],
          ),
        );
        o.cell = clamp(round(max(b[2] - b[0], b[3] - b[1]) / 10.5), 12, D.cell);
      }
    } // a shape from the list is a thing of its own, woven finely enough to be recognised
    if (U.mode == 'line') return U.n > 1 ? { ...o, top: true } : closed ? o : { ...o, loose: true };
    const wide = closed ? Math.sqrt(SH.room(o)) : 0;
    if (closed && (kind == 'stamp' || (!SH.thin(pts) && wide > 1.3 * radius()))) return o;
    if (closed && !SH.thin(pts) && wide > 26)
      return STAR[o.pat] ? o : { ...o, cell: clamp(floor(wide / 3.4), 12, cellOf()) };
    return { ...o, kind: 'paint', r: radius() }; // a small loop is woven more finely, a stroke becomes a band
  }
  function clothe(o, key) {
    // the same shape under another brush
    if (o.mode == 'graph') return o;
    const q = { ...o, fit: true, ang: 0 },
      whole = SH.shut(o);
    delete q.loose;
    if (/^n\d/.test(key)) {
      q.mode = 'line';
      q.n = +key.slice(1);
      q.closed = whole;
      if (o.r) delete q.r;
      if (q.n < 2 && !whole) q.loose = true;
      if (o.mode != 'line') q.top = true;
      return q;
    }
    if (key == 'hole') q.mode = 'hole';
    else {
      q.mode = 'area';
      q.pat = key;
      if (key == 'motif') Object.assign(q, woven_(o.mot ? o : U), { cell: 0 });
    }
    if (o.mode == 'line' && !whole) q.r = U.wide * sizeOf(o);
    return q;
  }
  const there = o =>
    pic.knot.strands.some(s => s.by == o.id) ||
    pic.bent.some(g => g.by == o.id) ||
    pic.parts.some(p => p.objs.some(q => (q.base || q).id == o.id && q.mode == 'area')) ||
    (o.mode == 'line' && SH.weave({ ...D, o: [o], walls: [] }, null, true).count[0] > 0); // a line that is woven into another one has no strand of its own
  function put(o) {
    act = null;
    U.met = true;
    D.o.push(o);
    if (o.mode != 'hole' && (rest.length || ms > 90)) {
      const L = [...rest, o];
      aside(L);
      rest = L;
      later();
    } else {
      build();
      if (o.mode != 'hole' && !there(o)) {
        D.o.pop();
        build();
      }
      if (tuned()) panel();
    }
    commit();
    hello();
  } // the brush stays in hand for the next stroke
  function choose(o, more = []) {
    sel = o;
    also = o ? more : [];
    nodes = false;
    dot = -1;
    near = null;
    group_ = '';
    lent = false;
    dock();
    ask();
  }
  function tapAt(p) {
    const o = SH.under(D, p, (11 * fat) / V.k)[0] || null;
    if (o || sel) choose(o);
    else ask();
  } // a touch without a stroke
  let glide = 0;
  function glideTo(to) {
    const a = { ...V },
      t0 = performance.now(),
      me = ++glide,
      run_ = () => {
        if (me != glide) return;
        const u = calm ? 1 : min(1, (performance.now() - t0) / 180),
          e = u * (2 - u);
        V = { k: a.k + (to.k - a.k) * e, x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e };
        ask();
        if (u < 1) requestAnimationFrame(run_);
      };
    run_();
  }
  const ring = (c, r, n, a, q) =>
    Array.from({ length: q ? 2 * n : n }, (_, i) => {
      const R = q && i % 2 ? r * q : r,
        t = a + (i * TAU) / (q ? 2 * n : n);
      return [c[0] + R * cos(t), c[1] + R * sin(t), 1];
    });
  const at = e => {
    const r = cv.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    return { x, y, p: [(x - V.x) / V.k, (y - V.y) / V.k] };
  };
  const crossingAt = p => {
    let b = null,
      d = 20 / V.k;
    for (const e of knot.graph.E) {
      const q = hypot(e.m[0] - p[0], e.m[1] - p[1]);
      if (q < d) {
        d = q;
        b = e;
      }
    }
    return b;
  };
  const surfaceAt = p => {
    let b = -1,
      d = 20 / V.k,
      at_ = null;
    const M = eye();
    pic.w.E.forEach((e, i) => {
      if (e.t < 0) return;
      const s = spot(M, e.m);
      if (pic.kind == 'space') {
        const v = SF.apply(M, e.m),
          n = pic.ball ? v : SF.apply(M, pic.mesh.t.N[i]);
        if (n[0] * -v[0] + n[1] * -v[1] + n[2] * (4.6 - v[2]) < 0.15) return;
      }
      const q = hypot(s[0] - p[0], s[1] - p[1]) * (pic.kind == 'space' ? 1 : 1);
      if (q < d) {
        d = q;
        b = i;
        at_ = s;
      }
    });
    return b < 0 ? null : { i: b, p: at_ };
  };
  let live = 0,
    touched = 0,
    wait_ = 0,
    load = 0;
  const soon = f => {
    cancelAnimationFrame(live);
    live = requestAnimationFrame(f);
  };
  const pace = f => {
    cancelAnimationFrame(live);
    const go_ = () => {
      if (!act) return;
      if (performance.now() < wait_) {
        live = requestAnimationFrame(go_);
        return;
      }
      const t = performance.now();
      f();
      const d = performance.now() - t;
      wait_ = performance.now() + (d < 18 ? 0 : d);
      if (!playing) clock = D.sec;
      ask();
    };
    live = requestAnimationFrame(go_);
  }; // as often as the machine can, but never so often that the finger has to wait
  const preview = o =>
    pace(() => {
      const q = o();
      if (!q) return;
      if (!rest.length && load < 40) build(q, true);
      else aside([...rest, q]);
      if (act.raw) act.seen = act.raw.length;
    });
  const moving = () =>
    pace(() => {
      if (!sel) return;
      settle();
      if (!act.apart && load < 40) build(null, true);
      else {
        if (!act.apart) {
          build(null, true, chosen());
          act.apart = true;
        }
        aside(chosen());
      }
    });
  const endDots = closed => {
    const a = act;
    $('finish').hidden = true;
    if (!a || a.kind != 'dots') return;
    act = null;
    const P = a.pts;
    if (P.length < 2 || (closed && P.length < 3)) {
      build();
      hello();
      return;
    }
    put(make('dots', P, closed));
  };
  const cancel = () => {
      if (act) clearTimeout(act.hold);
      if (act && act.craft) {
        act = null;
        Z = JSON.parse(hist[hi]);
        D = Z.at.chart;
        build();
        dock();
        return;
      }
      act = null;
      $('finish').hidden = U.tool != 'flip';
      hand = [];
      build();
      hello();
    },
    change = (q, o = {}) => {
      D = o.raw ? q : { ...D, ...q };
      Z.at[Z.ins] = D;
      if (!playing) clock = D.sec;
      build();
      if (!o.live) {
        commit();
        panel();
      }
    };
  const fingers = new Map();
  let pinch = null,
    many = null,
    space = false,
    tapped = [0, -1]; // many: how many fingers came down together, for the taps that undo and redo
  const disc = p => {
      const x = p[0] / RD,
        y = p[1] / RD,
        r = hypot(x, y),
        m = min(r, 0.96) / (r || 1);
      return [x * m, y * m];
    },
    slideTo = SF.carry; // the motion of the hyperbolic plane that carries the point under the finger along with it
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    glide++;
    fat = e.pointerType == 'mouse' ? 1 : 1.45;
    const q = at(e);
    fingers.set(e.pointerId, q);
    if (open_) {
      const back = !!away;
      open_ = '';
      pop();
      dock();
      if (back) {
        fingers.delete(e.pointerId);
        return;
      }
    }
    if (film) {
      filming(false);
      return;
    }
    if (demo) quiet();
    if (playing || clock < D.sec) done();
    if (fingers.size > 1) {
      if (act && act.kind != 'dots') cancel();
      const [a, b] = [...fingers.values()];
      if (fingers.size == 2)
        pinch = { d: hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, V: { ...V } };
      many = { n: fingers.size, t: many ? many.t : performance.now(), moved: many && many.moved };
      return;
    }
    const p = q.p,
      big = e.pointerType == 'mouse' ? 1 : 1.8,
      pan = { pan: 1, x: q.x, y: q.y, V: { ...V }, moved: 0 };
    if (e.button == 1 || e.button == 2 || space) {
      if (space) space = 2;
      act = act && act.kind == 'dots' ? act : pan;
      return;
    }
    if (Z.ins == 'splines') {
      const i = D.pts.findIndex(v => hypot(v[0] - p[0], v[1] - p[1]) * V.k < 13 * big);
      if (i >= 0) {
        if (performance.now() - tapped[0] < 380 && tapped[1] == i) {
          tapped = [0, -1];
          change({ pts: D.pts.filter((_, j) => j != i) });
          return;
        }
        tapped = [performance.now(), i];
        act = { pt: i, moved: 0 };
        ask();
        return;
      }
      act = D.free ? { raw: [p] } : { ...pan, tap: p };
      return;
    }
    if (Z.ins == 'chart') {
      act = craft.down(p, e) || pan;
      return;
    }
    if (Z.ins != 'draw') {
      act =
        pic.kind == 'space' || (pic.kind == 'disc' && pic.k)
          ? { spin: 1, p, x: q.x, y: q.y, M: eye(), moved: 0 }
          : { ...pan, cross: pic.kind == 'disc' ? p : null };
      return;
    }
    if (sel) {
      if (nodes) {
        const N = sel.pts,
          n = N.length,
          i = nearest(
            N.map(v => [v[0], v[1]]),
            p,
            14 * big,
          ),
          t = performance.now(),
          gap =
            i < 0
              ? 0
              : V.k *
                min(
                  ...[-1, 1]
                    .map(k => N[i + k] || (SH.shut(sel) && N[(i + k + n) % n]))
                    .filter(Boolean)
                    .map(q => hypot(q[0] - N[i][0], q[1] - N[i][1])),
                );
        if (i >= 0 && hypot(N[i][0] - p[0], N[i][1] - p[1]) * V.k < max(11, 0.4 * gap)) {
          if (t - tapped[0] < 380 && tapped[1] == i) {
            tapped = [0, -1];
            dot = i;
            DO.drop();
            return;
          }
          tapped = [t, i];
          act = { node: i, moved: 0 };
          if (dot != i) {
            dot = i;
            dock();
          }
          ask();
          return;
        }
        const z = sel.mode != 'graph' && SH.insert(sel, p);
        if (z && z.d * V.k < 12 * big && sel.pts.length < 400) {
          sel.pts = z.pts;
          dot = z.i;
          act = { node: z.i, moved: 1 };
          moving();
          dock();
          return;
        }
        act = pan;
        return; // pull a new point out of the line
      }
      const g = grips(),
        i = grab(p, big),
        b = room();
      if (i == 0 || i == 1) {
        act = { badge: i, p };
        return;
      }
      if (i >= 0) {
        act = {
          grip: i,
          turn: i == 3,
          g: g[i],
          b,
          was: chosen().map(o => ({ ...o })),
          p,
          moved: 0,
          off:
            i == 3
              ? [0, 0]
              : [
                  g[i][0] - (g[i][2] ? (g[i][0] < (b[0] + b[2]) / 2 ? b[0] : b[2]) : g[i][0]),
                  g[i][1] - (g[i][3] ? (g[i][1] < (b[1] + b[3]) / 2 ? b[1] : b[3]) : g[i][1]),
                ],
        };
        return;
      }
      const L = SH.under(D, p, (11 * fat) / V.k);
      if (e.shiftKey && L[0] && U.tool == 'pick') {
        const M = chosen(),
          q = M.includes(L[0]) ? M.filter(o => o != L[0]) : [...M, L[0]];
        choose(q[0] || null, q.slice(1));
        return;
      }
      if (chosen().some(o => L.includes(o))) {
        act = {
          move: 1,
          was: chosen().map(o => ({ ...o })),
          p,
          moved: 0,
          c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
          below: also.length ? L[0] : L.length > 1 ? L[(L.indexOf(sel) + 1) % L.length] : null,
          to: [
            [0, 0],
            ...D.o
              .filter(z => !chosen().includes(z))
              .slice(0, 40)
              .map(z => {
                const q = boxOf(z);
                return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
              }),
          ],
        };
        ask();
        return;
      }
    }
    if (U.tool == 'pick') {
      const o = SH.under(D, p, (11 * fat) / V.k)[0];
      if (o) {
        choose(o);
        const b = boxOf(o);
        act = {
          move: 1,
          fresh: 1,
          was: [{ ...o }],
          p,
          moved: 0,
          c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
          below: null,
          to: [
            [0, 0],
            ...D.o
              .filter(z => z != o)
              .slice(0, 40)
              .map(z => {
                const q = boxOf(z);
                return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
              }),
          ],
        };
      } else act = { box: 1, a: p, b: p, had: e.shiftKey ? chosen() : [] };
      ask();
      return;
    }
    if (U.tool == 'dots') {
      if (!act || act.kind != 'dots') {
        act = { kind: 'dots', pts: [], draw: 1 };
        if (sel) choose(null);
        hello();
      }
      const P = act.pts,
        z = i => hypot(P[i][0] - p[0], P[i][1] - p[1]) * V.k;
      if (P.length > 2 && z(0) < 15 * big) return endDots(true);
      if (P.length > 1 && z(P.length - 1) < 9 * big) return endDots(false);
      P.push(U.curve ? p : [p[0], p[1], 1]);
      act.at = null;
      $('finish').hidden = P.length < 2;
      if (P.length > 1) preview(() => make('dots', act.pts, false));
      ask();
      return;
    }
    if (U.tool == 'flip') {
      const x = crossingAt(p);
      if (x) {
        const m = x.w || x.m,
          s = (x.s + 1) % 3,
          w = D.walls.find(w => hypot(w.x - m[0], w.y - m[1]) < (x.c || D.cell) * 0.3);
        if (w) w.s = s;
        else D.walls.push({ x: m[0], y: m[1], s });
        if (!s && !D.gaps && !D.single) D.walls = D.walls.filter(w => w.s);
        build();
        commit();
      }
      return;
    }
    act =
      U.tool == 'erase' ? { rub: [p], ways: [] } : U.tool == 'stamp' ? { a: p, b: p, draw: 1 } : { raw: [p], draw: 1 };
    if (act.rub) {
      act.ways = [act.rub];
      ask();
    }
  });
  const still = () => {
    const a = act;
    if (!a || !a.raw || Z.ins != 'draw' || a.tidy) return;
    const f = SH.tidy(a.raw);
    if (!f) return;
    a.tidy = f;
    preview(() => make('pen', f.pts, f.closed));
    told = '';
    $('hint').textContent = 'Straightened. Lift to keep it.';
    $('hint').classList.remove('gone');
  }; // the finger rests at the end of a stroke
  cv.addEventListener('pointermove', e => {
    const q = at(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, q);
    if (pinch && fingers.size == 2) {
      const [a, b] = [...fingers.values()],
        x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2,
        d = hypot(a.x - b.x, a.y - b.y);
      if (many && !many.moved) {
        if (abs(d - pinch.d) + hypot(x - pinch.x, y - pinch.y) < 12) return;
        many.moved = true;
      }
      const k = clamp((pinch.V.k * d) / pinch.d, 0.06, 8);
      V.k = k;
      V.x = x - ((pinch.x - pinch.V.x) * k) / pinch.V.k;
      V.y = y - ((pinch.y - pinch.V.y) * k) / pinch.V.k;
      ask();
      return;
    }
    if (!act && e.pointerType == 'mouse') {
      if (Z.ins == 'draw' && U.tool == 'erase' && !sel) {
        near = q.p;
        ask();
      }
      const h =
        Z.ins == 'draw' && U.tool == 'flip' && !sel
          ? (crossingAt(q.p) || {}).m
          : Z.ins == 'weave' && !pic.error && !playing
            ? (surfaceAt(q.p) || {}).p
            : null;
      if ((h || '') + '' != (hover || '') + '') {
        hover = h || null;
        ask();
      }
      if (Z.ins == 'draw') cursor(q.p);
      else if (Z.ins == 'chart') craft.hover(q.p);
    }
    if (!act) return;
    const p = q.p;
    if (act.craft) {
      craft.move(act, p, e);
      ask();
      return;
    }
    if (act.badge != null) return;
    if (act.box) {
      act.b = p;
      ask();
      return;
    }
    if (act.pan) {
      if (hypot(q.x - act.x, q.y - act.y) > 4) act.moved = 1;
      if (act.moved) {
        V.x = act.V.x + q.x - act.x;
        V.y = act.V.y + q.y - act.y;
        ask();
      }
    } else if (act.spin) {
      const dx = q.x - act.x,
        dy = q.y - act.y;
      if (hypot(dx, dy) > 4) act.moved = 1;
      if (!act.moved) return;
      hover = null;
      D.M =
        pic.kind == 'space'
          ? SF.mul(SF.move(1, hypot(dx, dy) / (RS * V.k), atan2(dy, dx)), act.M)
          : SF.mul(slideTo(disc(act.p), disc(p)), act.M);
      ask();
    } else if (act.rub) {
      for (const c of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
        const z = at(c).p,
          l = act.rub[act.rub.length - 1];
        if (hypot(z[0] - l[0], z[1] - l[1]) * V.k > 2.5) act.rub.push(z);
      }
      ask();
    } else if (act.raw) {
      if (act.tidy) return;
      for (const c of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])
        act.raw.push(at(c).p);
      if (Z.ins != 'draw') {
        ask();
        return;
      }
      if (!act.far) {
        if (hypot(p[0] - act.raw[0][0], p[1] - act.raw[0][1]) * V.k < 9 * fat) return;
        act.far = true;
        if (sel) choose(null);
        hello();
      }
      if (!act.rest || hypot(p[0] - act.rest[0], p[1] - act.rest[1]) * V.k > 4) {
        act.rest = p;
        clearTimeout(act.hold);
        act.hold = setTimeout(still, 620);
      }
      preview(() => {
        const f = K.fit(act.raw);
        return act.raw.length > 2 && make('pen', f.pts, f.closed);
      });
      ask();
    } else if (act.pt != null) {
      act.moved = 1;
      const i = act.pt;
      soon(() => {
        if (act && act.pt == i) change({ pts: D.pts.map((v, j) => (j == i ? [p[0], p[1]] : v)) }, { live: true });
      });
    } else if (act.kind == 'dots') {
      act.at = p;
      ask();
    } else if (act.a) {
      act.b = p;
      const r = hypot(p[0] - act.a[0], p[1] - act.a[1]);
      if (!act.far) {
        if (r * V.k < 9 * fat) return;
        act.far = true;
        if (sel) choose(null);
        hello();
      }
      preview(() => make('stamp', ST.at(U.stamp, act.a, max(r, 0.8 * cellOf())), true));
    } else if (sel) {
      if (!act.moved && hypot(p[0] - (act.p || p)[0], p[1] - (act.p || p)[1]) * V.k < 3 && act.node == null) return;
      act.moved = 1;
      if (act.node != null) sel.pts = sel.pts.map((v, i) => (i == act.node ? [p[0], p[1], ...(v[2] ? [1] : [])] : v));
      else if (act.move) {
        let x = p[0] - act.p[0],
          y = p[1] - act.p[1];
        act.snap = null;
        if (!e.shiftKey) {
          const s = [0, 1].map(k => {
            const v = act.c[k] + (k ? y : x);
            let b = null,
              d = 6 / V.k;
            for (const q of act.to)
              if (abs(q[k] - v) < d) {
                d = abs(q[k] - v);
                b = q[k];
              }
            return b;
          });
          if (s[0] != null) x = s[0] - act.c[0];
          if (s[1] != null) y = s[1] - act.c[1];
          if (s[0] != null || s[1] != null) act.snap = s;
        }
        chosen().forEach((o, i) => Object.assign(o, SH.shift(act.was[i], x, y)));
      } // its middle catches on the middle of the page and of other shapes; Shift lets go
      else {
        const b = act.b,
          m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        if (act.turn) {
          let r = atan2(p[1] - m[1], p[0] - m[0]) - atan2(act.g[1] - m[1], act.g[0] - m[0]);
          const q = (round(r / (TAU / 24)) * TAU) / 24;
          if (!e.shiftKey && abs(r - q) < 0.06) r = q;
          chosen().forEach((o, i) => Object.assign(o, SH.turn(act.was[i], m, r)));
        } else {
          const q = [p[0] - act.off[0], p[1] - act.off[1]],
            gx = act.g[0] < m[0] ? b[0] : b[2],
            gy = act.g[1] < m[1] ? b[1] : b[3],
            ax = 2 * m[0] - gx,
            ay = 2 * m[1] - gy,
            f = (x, a, g) => (abs(g - a) < 1e-6 ? 1 : clamp((x - a) / (g - a), 0.05, 40));
          let sx = act.g[2] ? f(q[0], ax, gx) : 1,
            sy = act.g[3] ? f(q[1], ay, gy) : 1;
          if (act.grip < 4 && !e.shiftKey) sx = sy = max(sx, sy);
          chosen().forEach((o, i) =>
            Object.assign(o, SH.stretch(act.was[i], ax, ay, sx, sy), o.r && !also.length ? { r: act.was[i].r } : {}),
          );
        }
      } // a painted band keeps its width
      moving();
    }
  });
  const cursor = p => {
    const g = sel && !nodes ? grab(p, 1) : -1,
      i =
        nodes && sel
          ? nearest(
              sel.pts.map(v => [v[0], v[1]]),
              p,
              14,
            )
          : -1,
      over_ = sel && SH.under({ ...D, o: chosen() }, p, 11 / V.k).length;
    cv.style.cursor =
      g == 3 || i >= 0
        ? 'grab'
        : g == 2
          ? 'nwse-resize'
          : g >= 4
            ? g % 2
              ? 'ew-resize'
              : 'ns-resize'
            : g >= 0
              ? 'pointer'
              : over_
                ? 'move'
                : U.tool == 'erase'
                  ? 'none'
                  : U.tool == 'flip'
                    ? 'pointer'
                    : U.tool == 'pick'
                      ? SH.under(D, p, 11 / V.k).length
                        ? 'pointer'
                        : 'default'
                      : 'crosshair';
  };
  const up = e => {
    fingers.delete(e.pointerId);
    if (many) {
      if (!fingers.size) {
        const m = many;
        many = pinch = null;
        if (!m.moved && performance.now() - m.t < 380 && STEPS[Z.ins]) step(m.n > 2 ? 1 : -1);
        ask();
      }
      return;
    }
    if (!act || act.kind == 'dots') return;
    const a = act;
    cancelAnimationFrame(live);
    clearTimeout(a.hold);
    if (a.craft) {
      act = null;
      craft.up(a);
      ask();
      return;
    }
    if (a.badge != null) {
      act = null;
      if (hypot(at(e).p[0] - a.p[0], at(e).p[1] - a.p[1]) * V.k < 30) a.badge ? DO.dup() : DO.del();
      return;
    }
    if (a.box) {
      act = null;
      const x0 = min(a.a[0], a.b[0]),
        x1 = max(a.a[0], a.b[0]),
        y0 = min(a.a[1], a.b[1]),
        y1 = max(a.a[1], a.b[1]);
      if (hypot(x1 - x0, y1 - y0) * V.k < 8) {
        choose(null);
        return;
      }
      const L = D.o.filter(o => {
          const b = boxOf(o),
            x = min(b[2], x1) - max(b[0], x0),
            y = min(b[3], y1) - max(b[1], y0);
          return (
            (x > 0 && y > 0 && x * y > 0.5 * max(1, b[2] - b[0]) * max(1, b[3] - b[1])) ||
            (o.mode == 'line' && o.pts.every(q => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1))
          );
        }),
        M = [...new Set([...a.had, ...L])];
      choose(M[0] || null, M.slice(1));
      return;
    }
    if (a.pan) {
      act = null;
      if (!a.moved && a.tap) {
        const p = a.tap;
        let i = D.pts.length;
        if (pic.path && pic.path.length) {
          let d = 12 / V.k,
            s = -1;
          for (const v of pic.path) {
            const q = hypot(v.p[0] - p[0], v.p[1] - p[1]);
            if (q < d) {
              d = q;
              s = v.seg;
            }
          }
          if (s >= 0) i = s + 1;
        }
        if (D.pts.length < 60) change({ pts: [...D.pts.slice(0, i), p, ...D.pts.slice(i)] });
      } else if (!a.moved && a.cross) openAt(a.cross);
      ask();
    } else if (a.spin) {
      act = null;
      if (!a.moved) {
        if (Z.ins == 'weave') openAt(a.p);
      } else {
        D.M = pic.glide ? SF.recentre(pic.mesh, D.M) : SF.tidy(pic.kind == 'space' ? 1 : pic.k, D.M);
        commit();
      }
      ask();
    } else if (a.pt != null) {
      act = null;
      if (a.moved) {
        tapped = [0, -1];
        build();
        commit();
        panel();
      }
      ask();
    } else if (a.rub) {
      act = null;
      const P = a.rub.filter((p, i) => !i || i == a.rub.length - 1 || i % max(1, Math.ceil(a.rub.length / 400)) == 0),
        o = SH.erase(D, P, rubber());
      if (o.length == D.o.length && o.every((q, i) => q == D.o[i])) {
        ask();
        return;
      }
      D.o = o;
      nid = max(nid, ...o.map(q => q.id + 1));
      build();
      commit();
      hello();
    } else if (a.raw && Z.ins == 'draw') {
      act = null;
      if (!a.far) {
        tapAt(a.raw[0]);
        return;
      }
      const f = a.tidy || K.fit(a.raw);
      put(make('pen', f.pts, f.closed));
      told = '';
    } else if (a.raw) {
      act = null;
      const f = K.fit(a.raw),
        L = a.raw.reduce((s, p, i) => (i ? s + hypot(p[0] - a.raw[i - 1][0], p[1] - a.raw[i - 1][1]) : 0), 0);
      if (L < 30) build();
      else {
        const n = max(3, min(24, round(L / 130))),
          P = f.pts.map(p => [p[0], p[1]]),
          c = [0];
        if (f.closed) P.push(P[0]);
        for (let i = 1; i < P.length; i++) c.push(c[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        const m = f.closed ? n : n - 1,
          pts = Array.from({ length: n }, (_, i) => {
            const s = (c[c.length - 1] * i) / m;
            let j = 0;
            while (j < c.length - 2 && c[j + 1] < s) j++;
            const t = (s - c[j]) / (c[j + 1] - c[j] || 1);
            return [P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t];
          });
        change({ pts, closed: f.closed });
        if (D.auto && !calm) play(0);
      }
    } else if (a.a) {
      act = null;
      if (!a.far) tapAt(a.a);
      else put(make('stamp', ST.at(U.stamp, a.a, max(hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]), 0.8 * cellOf())), true));
    } else {
      act = null;
      if (a.moved) {
        build();
        commit();
        dock();
      } else {
        if (a.fresh) {
          touched = performance.now();
          ask();
          return;
        }
        if (a.below && (e.pointerType != 'mouse' || performance.now() - touched > 420)) choose(a.below);
        touched = performance.now();
      }
      ask();
    } // touching a shape again picks the one beneath it; two quick clicks open its points
  };
  const openAt = p => {
    if (pic.error) return;
    const x = surfaceAt(p);
    if (x) change(INS.weave.toggle(D, x.i), { raw: true });
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pinch = many = null;
    if (act && act.kind != 'dots') cancel();
  });
  cv.addEventListener('pointerleave', () => {
    if (near) {
      near = null;
      ask();
    }
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('dblclick', () => {
    if (Z.ins == 'draw' && sel && !also.length && !nodes) DO.nodes();
  });
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const q = at(e);
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), q.x, q.y);
      else if (abs(e.deltaY) >= 80 && !e.deltaX) zoom(Math.exp(-Math.sign(e.deltaY) * 0.16), q.x, q.y);
      else {
        V.x -= e.deltaX;
        V.y -= e.deltaY;
        ask();
      }
    },
    { passive: false },
  );
  const remove = () => {
    if (sel) {
      const L = chosen();
      D.o = D.o.filter(o => !L.includes(o));
      done();
      build();
      commit();
      choose(null);
      hello();
    }
  };
  addEventListener('keyup', e => {
    if (e.key == ' ' && space) {
      if (space == 1 && Z.ins != 'chart') dr_() && !film ? filming(true) : playing ? stop() : play();
      space = false;
    }
  });
  const dr_ = () => Z.ins == 'draw'; // held down it moves the page, a short press plays
  addEventListener('keydown', e => {
    if (window.Library && Library.busy) return;
    if (
      e.target.matches('input:not([type=range]):not([type=checkbox]),textarea') ||
      document.querySelector('dialog[open]')
    )
      return;
    const k = e.key.toLowerCase(),
      m = e.ctrlKey || e.metaKey,
      dr = Z.ins == 'draw';
    if (m && k == 'z') {
      e.preventDefault();
      step(e.shiftKey ? 1 : -1);
    } else if (m && k == 'y') {
      e.preventDefault();
      step(1);
    } else if (m && k == 'd' && dr && sel) {
      e.preventDefault();
      DO.dup();
    } else if (m && k == 'd' && Z.ins == 'chart' && craft.sel) {
      e.preventDefault();
      craft.click({ cf: 'dup' });
    } else if (m && k == 'a' && dr && D.o.length) {
      e.preventDefault();
      DO.all();
    } else if (m) return;
    else if (!$('start').hidden) return;
    else if (Z.ins == 'chart' && craft.key(k, e)) e.preventDefault();
    else if (k == ' ' && !e.target.matches('button,input,summary')) {
      e.preventDefault();
      if (!e.repeat) space = 1;
    } else if (/^[1-4]$/.test(k) && STEPS[Z.ins] && !e.target.matches('input')) goStep(STEPS[Z.ins][k - 1][0]);
    else if (k == 'enter' && act && act.kind == 'dots') endDots(false);
    else if (k == 'escape') {
      if (act) cancel();
      else if (open_) {
        open_ = '';
        pop();
        dock();
      } else if (film) filming(false);
      else if (nodes) DO.nodes();
      else if (sel) choose(null);
      else if (/dots|flip/.test(U.tool)) setTool('line');
    } else if (dr && (k == 'delete' || k == 'backspace') && sel) {
      e.preventDefault();
      if (nodes && dot >= 0) DO.drop();
      else remove();
    } else if (dr && (k == '[' || k == ']')) {
      if (sel) DO[k == '[' ? 'back' : 'front']();
      else bigger(k == ']' ? 1.12 : 1 / 1.12);
    } else if (/^arrow/.test(k) && e.target == cv) {
      e.preventDefault();
      const d = e.shiftKey ? 20 : 4,
        x = k == 'arrowleft' ? -d : k == 'arrowright' ? d : 0,
        y = k == 'arrowup' ? -d : k == 'arrowdown' ? d : 0;
      if (dr && sel) {
        chosen().forEach(o => Object.assign(o, SH.shift(o, x, y)));
        build();
        commit();
      } else if (pic.kind == 'space' || (pic.kind == 'disc' && pic.k)) {
        D.M = SF.mul(SF.move(pic.kind == 'space' ? 1 : -1, d * 0.02, atan2(y, x)), eye());
        if (pic.glide) D.M = SF.recentre(pic.mesh, D.M);
        ask();
        keep();
      } else {
        V.x += x * 3;
        V.y += y * 3;
        ask();
      }
    } else if (dr && !e.target.matches('input')) {
      const t = { v: 'pick', b: 'line', p: 'line', f: 'fill', s: 'stamp', e: 'erase', l: 'dots', x: 'flip' }[k];
      if (t) setTool(t);
      else if (k == 'm' || k == 'c') show(k == 'm' ? 'mirror' : 'colour');
    }
  });
  function setTool(t) {
    // line and fill are the same hand with another brush
    if (act) cancel();
    if (t == 'line' || t == 'fill') {
      U.mode = t == 'line' ? 'line' : 'area';
      t = 'draw';
    } else if (t == 'cut') {
      U.mode = 'hole';
      t = 'draw';
    } else if (t == 'stamp') U.mode = 'area';
    U.tool = t;
    hover = near = null;
    if (sel) {
      sel = null;
      also = [];
      nodes = false;
      dot = -1;
    }
    if (film) filming(false);
    if (t == 'flip' || t == 'dots') done();
    $('finish').hidden = t != 'flip';
    $('finish').textContent = t == 'flip' ? 'Done with crossings' : 'Finish this line';
    here.draw = 'draw';
    marks();
    dock();
    keep();
    told = '';
    hello();
    ask();
  }
  const marks = () => {
    cv.style.cursor =
      Z.ins == 'chart'
        ? 'default'
        : Z.ins != 'draw'
          ? Z.ins == 'splines'
            ? 'crosshair'
            : 'grab'
          : U.tool == 'flip'
            ? 'pointer'
            : U.tool == 'pick'
              ? 'default'
              : 'crosshair';
  };

  /* ---------- moving between instruments ---------- */
  const NAME = i => (i == 'draw' ? 'Knot picture' : i == 'chart' ? 'Craft pattern' : INS[i].name),
    tuned = () => (STEPS[Z.ins] ? false : narrow.matches ? sheet : U.side),
    preset = (i, n) => {
      if (i == 'draw') return example(n);
      if (i == 'chart') return craft.preset(n);
      const [, q, l] = INS[i].presets[n],
        f = { ...COMMON(), look: { ...((l && l.look) || (/weave|knots|ropes/.test(i) ? BROAD : LOOKS[0][1])) } };
      return cleanAt(i, { ...f, ...INS[i].fresh(), ...q, ...(l || {}), look: f.look });
    };
  function go(i, d, o = {}) {
    settle();
    if (d || i != Z.ins) tuck();
    crisp = 1;
    times = [];
    if (act) {
      clearTimeout(act.hold);
      act = null;
    }
    $('finish').hidden = true;
    if (demo) quiet();
    pack();
    const same = i == Z.ins;
    Z.ins = i;
    if (STEPS[i] && (d || !Z.at[i])) {
      cur[i] = o.id || 0;
      hist = [];
      hi = -1;
    }
    D = d || Z.at[i] || (i == 'chart' ? craft.fresh() : i == 'draw' ? drawFresh() : carry(preset(i, 0)));
    Z.at[i] = D;
    sel = null;
    also = [];
    nodes = false;
    away = null;
    every = false;
    if (i == 'chart') craft.reset();
    dot = -1;
    open_ = '';
    extra = null;
    hand = [];
    hover = near = null;
    film = false;
    if (/dots|flip/.test(U.tool)) U.tool = 'draw';
    clock = D.sec;
    build();
    side();
    if (!same) sheet = false;
    panel();
    pop();
    marks();
    picks();
    fit();
    commit();
    hello();
    if (STEPS[i])
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (Z.ins == i && !act) {
            cv.getBoundingClientRect();
            if (snugly()) fit();
          }
        }),
      );
    if (i != 'chart' && o.play !== false && !calm && (d || !same)) play(0);
    else done();
  }
  function side() {
    // what stands round the page: the steps of a studio, or an instrument's starting points
    const i = Z.ins,
      B = document.body.classList;
    B.toggle('draw', i == 'draw');
    B.toggle('steps', !!STEPS[i]);
    B.toggle('film', film);
    $('where').textContent = { draw: 'Knot picture', chart: 'Craft pattern' }[i] || NAME(i);
    $('see').hidden = i != 'chart';
    if (!STEPS[i]) {
      $('tools').innerHTML = INS[i].presets.map((p, n) => thumb(i, n, p[0])).join('');
      $('tools').scrollTop = $('tools').scrollLeft = 0;
    }
    dock();
  }
  const COLS = 8,
    first = {};
  let total = 0;
  const thumb = (ins, i, name) => {
    const n = first[ins] + i,
      c = n % COLS,
      r = floor(n / COLS);
    return `<button type="button" class="pre" data-ex="${ins}:${i}" aria-pressed="false"><i class="th" style="background-size:${COLS * 100}% ${Math.ceil(total / COLS) * 100}%;background-position:${(c / (COLS - 1)) * 100}% ${(r / max(1, Math.ceil(total / COLS) - 1)) * 100}%"></i>${name}</button>`;
  };
  const picks = () => {
    if (STEPS[Z.ins]) return;
    const s = JSON.stringify(INS[Z.ins].clean({ ...D, M: null }));
    [...$('tools').querySelectorAll('.pre')].forEach((b, i) =>
      b.setAttribute(
        'aria-pressed',
        JSON.stringify(INS[Z.ins].clean({ ...INS[Z.ins].fresh(), ...INS[Z.ins].presets[i][1] })) == s,
      ),
    );
  };

  /* ---------- controls ---------- */
  const shown = v => String(+(+v).toFixed(2)).replace('-', '−'),
    J = v => esc(JSON.stringify(v)),
    seg = (key, L, v) =>
      `<div class="${L.length > 5 || L.length * max(...L.map(x => String(x[1]).length)) > 42 ? 'wrap' : 'seg'}" role="group">${L.map(([a, t]) => `<button type="button" data-set="${key}" data-v="${J(a)}" aria-pressed="${JSON.stringify(a) == JSON.stringify(v)}">${esc(t)}</button>`).join('')}</div>`;
  const sl = (key, t, a, b, v, u = '', s = 1) =>
      `<label class="sl"><span>${t}</span><input type="range" data-num="${key}" min="${a}" max="${b}" step="${s}" value="${v}"><output data-u="${u}">${shown(v)}${u}</output></label>`,
    ck = (key, t, v) => `<label class="ck"><input type="checkbox" data-ck="${key}"${v ? ' checked' : ''}> ${t}</label>`;
  const control = c => {
    const v = c.k ? get(D, c.k) : null;
    return c.t == 'num'
      ? sl(c.k, esc(c.label), c.a, c.b, v, c.unit, c.step)
      : c.t == 'seg'
        ? `<div><p class="lab">${esc(c.label)}</p>${seg(c.k, c.list, v)}</div>`
        : c.t == 'ck'
          ? ck(c.k, esc(c.label), v)
          : c.t == 'text'
            ? `<label class="tx"><span>${esc(c.label)}</span><input type="text" data-text="${c.k}" value="${esc(v)}" placeholder="${esc(c.hint)}" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text"></label>`
            : c.t == 'btn'
              ? `<button type="button" data-do="${c.go}">${esc(c.label)}</button>`
              : c.t == 'note'
                ? `<p class="note">${esc(c.text)}</p>`
                : `<details${U.fold ? ' open' : ''}><summary>${esc(c.label)}</summary><div>${c.list.map(control).join('')}</div></details>`;
  };
  const factList = F =>
    F.length
      ? `<ul class="facts">${F.map(([a, b, ok]) => `<li${ok === false ? ' class="no"' : ''}><i>${ok ? '✓' : ok === false ? '✗' : '·'}</i><div><b>${esc(a)}</b><br><span>${esc(b)}</span></div></li>`).join('')}</ul>`
      : '';
  /* ---------- brushes and tools: what they show belongs to the shape that is being changed, or else to the brush in hand ---------- */
  const svg = d => `<svg class="i" viewBox="0 0 24 24"><path d="${d}"/></svg>`,
    keyOf = o =>
      o.mode == 'line'
        ? 'n' + (o.n < 3 ? o.n : o.n < 5 ? 4 : o.n < 7 ? 6 : 8)
        : o.mode == 'hole'
          ? 'hole'
          : o.mode == 'graph'
            ? ''
            : o.pat;
  const ACTS = [
    ['del', 'Delete', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
    ['dup', 'Copy', 'M9 9h11v11H9zM5 15H4V4h11v1'],
    ['front', 'To front', 'M8 8h12v12H8zM4 14V4h10'],
    ['back', 'To back', 'M4 4h12v12H4zM20 10v10H10'],
    ['nodes', 'Points', 'M5 17C7 7 17 7 19 17M3 17h4v4H3zM17 17h4v4h-4zM10 6.500h4v4h-4z'],
    ['close', 'Done', 'M5 12.500l4.500 4.500L19 7'],
  ];
  const PTS = [
    ['corner', 'Corner', 'M4 19L12 5l8 14'],
    ['drop', 'Remove', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
    ['simple', 'Fewer', 'M4 16c4-12 12-12 16 0M4 16h.01M20 16h.01M12 7h.01'],
    ['nodes', 'Done', 'M5 12.500l4.500 4.500L19 7'],
  ];
  /* The steps stand in the order in which one takes them, and only what belongs to the open one is shown under them. */
  const STEPS = {
    draw: [
      ['draw', 'Draw'],
      ['weave', 'Weave'],
      ['colour', 'Colour'],
      ['save', 'Save'],
    ],
    chart: [
      ['craft', 'Craft'],
      ['design', 'Design'],
      ['yarn', 'Colours'],
      ['make', 'Make'],
    ],
  };
  let here = { draw: 'draw', chart: 'craft' },
    mirrors = false,
    row_ = '',
    group_ = '',
    every = false,
    lent = false; // lent: the last shape was chosen by the Weave step, not by a hand; row_: which shapes are listed; group_: lines or fills; every: a weave is meant for the whole page
  const toolNow = () =>
      /dots|flip/.test(U.tool)
        ? 'line'
        : U.tool == 'draw'
          ? U.mode == 'line'
            ? 'line'
            : U.mode == 'hole'
              ? 'erase'
              : 'fill'
          : U.tool,
    aims = () => (every ? D.o.filter(o => /line|area/.test(o.mode)) : chosen()),
    act_ = (k, t, d, off) =>
      `<button type="button" data-do="${k}"${off ? ' disabled' : ''}>${svg(d)}<span>${t}</span></button>`,
    kit = (L, on, key) =>
      `<div class="kit" role="toolbar" aria-label="Tools">${L.map(([k, t, d]) => `<button type="button" data-${key}="${k}" aria-pressed="${on == k}">${svg(d)}<span>${t}</span></button>`).join('')}</div>`,
    tabs = (key, L, on) =>
      `<div class="chips" role="group">${L.map(([k, t]) => `<button type="button" data-${key}="${k}" aria-pressed="${k == on}">${esc(t)}</button>`).join('')}</div>`;
  const OPTS = {
    draw() {
      const t = toolNow(),
        top = kit(KIT, t, 'tool'),
        size = `<div>${sl('size', 'Thickness', 12, 96, round(cellOf()))}</div>`;
      if (t == 'stamp') return top + shapesList();
      if (sel) return top + picked();
      if (t == 'pick')
        return (
          top +
          `<p class="note">Tap a shape to select it, or drag a box round several.</p>${D.o.length ? '<div class="row"><button type="button" data-do="all">Select all</button><button type="button" data-do="wipe">Clear the page</button></div>' : ''}`
        );
      if (t == 'erase')
        return (
          top +
          seg(
            'rub',
            [
              ['erase', 'Rub out'],
              ['cut', 'Cut out a loop'],
            ],
            U.tool == 'erase' ? 'erase' : 'cut',
          ) +
          size
        );
      const how = U.sym > 1 ? `Repeated ${U.sym} times` : U.mir ? 'Mirrored' : 'Mirror and repeat';
      return (
        top +
        size +
        `<div><button type="button" data-do="mirrors" aria-expanded="${mirrors}" style="width:100%">${how}</button></div>${mirrors ? folds() : ''}`
      );
    },
    weave() {
      const T = aims(),
        o = T[0] || U,
        g = group_ || (o.mode == 'line' ? 'line' : 'area'),
        key = T.length ? (T.every(q => keyOf(q) == keyOf(o)) ? keyOf(o) : '') : keyOf(U),
        what = every
          ? 'Every shape'
          : T.length > 1
            ? `${T.length} selected shapes`
            : T.length
              ? 'The selected shape'
              : 'The next one you draw',
        L = BRUSHES.filter(([k]) => k != 'hole' && /^n\d/.test(k) == (g == 'line'));
      return `<div class="aim"><h2>${what}</h2>${D.o.length > 1 ? ck('every', 'All shapes', every) : ''}</div>${tabs(
        'group',
        [
          ['line', 'Line'],
          ['area', 'Fill'],
        ],
        g,
      )}<div class="sws2 run">${L.map(([k, t]) => `<button type="button" data-b="${k}" aria-pressed="${key == k}">${swatch(k)}<span>${t}</span></button>`).join('')}</div>${key == 'motif' && g == 'area' ? library(o) : ''}<details${U.fold ? ' open' : ''}><summary>Fine settings</summary><div>${drawPanel()}</div></details>`;
    },
    colour: () => dyes(),
  };
  const folds = () => {
    const o = sel || U;
    return `<div class="grid folds run">${FOLDS.map(([n, m, t]) => `<button type="button" data-fold="${n}${m ? 'm' : ''}" aria-pressed="${o.sym == n && (n > 1 || !!o.mir == m)}" aria-label="${n > 1 ? t + ' times round' : t}">${petals(n, n > 1 ? o.mir : m)}<span>${n > 1 ? '×' + t : t}</span></button>`).join('')}</div>${o.sym > 1 ? ck('mir', 'Mirror each part as well', o.mir) : ''}`;
  };
  function picked() {
    // what can be done with the shapes that are selected
    const L = chosen(),
      p = nodes && dot >= 0 && sel.pts[dot];
    if (nodes)
      return `<h2>Points of this shape</h2><div class="kit do">${PTS.map(([k, t, d]) => act_(k, k == 'corner' && p && p[2] ? 'Smooth' : t, k == 'corner' && p && p[2] ? 'M4 19C6 3 18 3 20 19' : d, (k == 'corner' && !p) || (k == 'drop' && !(p && sel.mode != 'graph' && SH.drop(sel, dot))) || (k == 'simple' && (sel.mode == 'graph' || sel.pts.length < 6)))).join('')}</div><p class="note">Drag a point, or press on the line to pull out a new one.</p>`;
    return `<h2>${L.length > 1 ? L.length + ' shapes selected' : 'One shape selected'}</h2><div class="kit do">${ACTS.map(([k, t, d]) => act_(k, t, d, k == 'nodes' && L.length > 1)).join('')}</div>${L.length < 2 && sel.mode != 'graph' ? `<div>${sl('size', 'Size of its weave', 12, 96, round(sizeOf(sel)))}</div>` : ''}`;
  }
  const outline_ = p =>
    `<svg viewBox="-1.15 -1.15 2.3 2.3" aria-hidden="true"><path d="M${K.outline({
      pts: p.map(q => [q[0] * 100, q[1] * 100, q[2]]),
      closed: true,
    })
      .filter((_, i) => i % 2 == 0)
      .map(q => (q[0] / 100).toFixed(2) + ' ' + (q[1] / 100).toFixed(2))
      .join('L')}Z"/></svg>`;
  const shapesList = () => {
    const T = [
        ['any', 'Everyday', l => !l[3]],
        ['year', 'Feasts', l => l[3]],
      ],
      on = T.find(t => t[0] == row_) || T[0],
      year = l => FEASTS.findIndex(q => q.id == l[3]);
    return (
      tabs('row', T, on[0]) +
      `<div class="grid run">${ST.LIST.filter(on[2])
        .sort((a, b) => year(a) - year(b))
        .map(([k, t, p]) => `<button type="button" data-stamp="${k}">${outline_(p)}<span>${t}</span></button>`)
        .join('')}</div>`
    );
  };
  function library(o) {
    // the pictures a cloth can show
    const own_ = !MO.LIST.some(l => l[0] == o.mot),
      g = k =>
        MO.LIST.filter(l => l[2] == k)
          .map(
            ([k, n]) =>
              `<button type="button" data-mot="${k}" aria-pressed="${o.mot == k}">${motPic(k)}<span>${esc(n)}</span></button>`,
          )
          .join('');
    return `<div class="mots run">${own_ ? `<button type="button" data-mot="${o.mot}" aria-pressed="true">${motPic(o.mot)}<span>Your own</span></button>` : ''}${g('pic')}${g('net')}</div><div class="say"><input type="text" id="words" maxlength="60" placeholder="Your own words" aria-label="Your own words" autocomplete="off" enterkeyhint="done"><button type="button" data-do="words">Weave</button></div><div class="row"><button type="button" data-do="stencil">From a photo of yours</button></div>${said ? `<p class="note" role="status">${esc(said)}</p>` : ''}`;
  }
  const dyes = () =>
    `<div class="tabl" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab == k}">${t}</button>`).join('')}</div>${{ themes: themesTab, ribbons: ribbonsTab, page: groundTab }[tab]()}`;
  function dock() {
    const i = Z.ins,
      L = STEPS[i];
    if (!L) return;
    const now = here[i],
      O = $('opts'),
      key = i + now + (i == 'draw' ? toolNow() + tab : craft.at()),
      same = O.dataset.on == key,
      y = O.scrollTop,
      runs = [...O.querySelectorAll('.run,.chips')].map(r => r.scrollLeft),
      typed = $('words') ? $('words').value : '',
      focus = document.activeElement && O.contains(document.activeElement) ? document.activeElement.dataset : null,
      was = focus && Object.entries({ ...focus })[0];
    $('steps').innerHTML = L.map(
      ([k, t], n) =>
        `<button type="button" data-step="${k}"${k == now ? ' aria-current="step"' : ''}><i>${n + 1}</i>${t}</button>`,
    ).join('');
    O.innerHTML = i == 'chart' ? craft.opts(now) : OPTS[now]();
    O.dataset.on = key;
    if ($('words')) $('words').value = typed;
    if (same) {
      O.scrollTop = y;
      [...O.querySelectorAll('.run,.chips')].forEach((r, i) => (r.scrollLeft = runs[i] || 0));
    } else O.scrollTop = 0;
    for (const r of O.querySelectorAll('.run,.chips')) {
      const b = r.querySelector('[aria-pressed=true]');
      if (b && r.scrollWidth > r.clientWidth + 2) {
        const x = b.offsetLeft - r.offsetLeft;
        if (x < r.scrollLeft + 10 || x + b.offsetWidth > r.scrollLeft + r.clientWidth - 10)
          r.scrollLeft = x - (r.clientWidth - b.offsetWidth) / 2;
      }
    }
    if (was) {
      const b = [...O.querySelectorAll('button,input')].find(q => q.dataset[was[0]] === was[1]);
      if (b) b.focus({ preventScroll: true });
    }
    samples();
    peek();
  }
  function goStep(k) {
    const i = Z.ins;
    if (k == 'save') {
      $('out').click();
      return;
    }
    if (act) cancel();
    settle();
    said = '';
    if (i == 'draw') {
      every = false;
      if (k == 'weave' && !sel && D.o.length) {
        choose(D.o[D.o.length - 1]);
        lent = true;
      } else if (sel && k != 'weave' && (lent || (k == 'draw' && U.tool != 'pick'))) choose(null);
      if (k == 'colour') {
        tab = sel ? 'ribbons' : 'themes';
        mending = 'own';
      }
      if (film) filming(false);
    }
    here[i] = k;
    dock();
    if (i == 'chart') craft.enter(k);
    told = '';
    hello();
    ask();
  }
  const swatch = (k, w = 54, h = 60, more = '') => {
    const d = min(2, devicePixelRatio || 1);
    return `<canvas data-m="${k}" width="${w * d}" height="${h * d}" style="width:${w}px;height:${h}px"${more} aria-hidden="true"></canvas>`;
  };
  const PLUS = svg('M12 6v12M6 12h12'),
    dots3 = L => `<i class="dots">${L.map(c => `<b style="background:${tint(c)}"></b>`).join('')}</i>`,
    strip = (c, w = 66, h = 40, W = 24) => {
      const d = min(2, devicePixelRatio || 1);
      return `<canvas data-strip="${esc(c)}" data-w="${W}" width="${w * d}" height="${h * d}" style="width:${w}px;height:${h}px" aria-hidden="true"></canvas>`;
    },
    well = (key, v, t, more = '') =>
      `<label class="own1" style="background:${v}" title="${t}"><input type="color" ${key} value="${v}" aria-label="${t}"${more}></label>`;
  const TABS = [
      ['themes', 'Themes'],
      ['ribbons', 'Ribbons'],
      ['page', 'Ground'],
    ],
    FULL = 8; // so many ribbons at most
  function pop() {
    // the instruments have their colours in a small window
    const P = $('pop');
    P.hidden = !open_;
    if (!open_) {
      P.innerHTML = '';
      delete P.dataset.on;
      return;
    }
    const y = P.dataset.on == tab ? P.scrollTop : 0,
      r0 = P.querySelector('.chips'),
      x = r0 ? r0.scrollLeft : 0;
    P.dataset.on = tab;
    P.setAttribute('aria-label', 'Colours');
    P.innerHTML =
      `<button type="button" class="sq x" data-do="shutpop" aria-label="Close">${svg('M6 6l12 12M18 6L6 18')}</button>` +
      dyes();
    P.scrollTop = y;
    const r = P.querySelector('.chips');
    if (r) r.scrollLeft = x;
    samples();
  }
  let away = null;
  function peek() {
    // on a phone the options may take a good part of the page: then the drawing moves into the part that stays free, and back afterwards
    if (!W || !STEPS[Z.ins] || film) return;
    const r = cv.getBoundingClientRect();
    if ((Z.ins == 'draw' && !D.o.length) || Z.ins == 'chart') return;
    const b = box(),
      l = b[0] * V.k + V.x,
      t = b[1] * V.k + V.y,
      w = (b[2] - b[0]) * V.k,
      h = (b[3] - b[1]) * V.k,
      tight = narrow.matches && here.draw != 'draw';
    if (!tight) {
      if (away) {
        const a = away;
        away = null;
        if (hypot(V.x - a.to.x, V.y - a.to.y) < 60 && abs(V.k / a.to.k - 1) < 0.02)
          requestAnimationFrame(() => glideTo({ ...a.V, x: a.V.x + (W - a.W) / 2, y: a.V.y + (H - a.H) / 2 }));
      }
      return;
    }
    requestAnimationFrame(() => {
      const q = cv.getBoundingClientRect(),
        W1 = q.width,
        H1 = q.height,
        p = 14,
        k = clamp(min((W1 - 2 * p) / (b[2] - b[0]), (H1 - 2 * p) / (b[3] - b[1])), 0.05, 3);
      if (away ? abs(away.H1 - H1) < 24 : h <= H1 && t >= 0 && t + h <= H1 && l > -4 && l + w < W1 + 4) return;
      const to = { k, x: W1 / 2 - ((b[0] + b[2]) / 2) * k, y: H1 / 2 - ((b[1] + b[3]) / 2) * k };
      away = { V: away ? away.V : { ...V }, W: away ? away.W : W, H: away ? away.H : r.height, to, H1 };
      glideTo(to);
    });
  }
  /* themes: one touch dresses the page */
  const motPic = (k, w = 58, h = 48) => {
    const d = min(2, devicePixelRatio || 1);
    return `<canvas data-mots="${esc(k)}" width="${w * d}" height="${h * d}" style="width:${w}px;height:${h}px" aria-hidden="true"></canvas>`;
  };
  function threads(c, mot, a, b, o = {}) {
    // a motif the way its crossings show it: one square for each
    const d = c.width / parseFloat(c.style.width),
      w = c.width / d,
      h = c.height / d,
      x = c.getContext('2d'),
      g = MO.draft({ mot, once: !MO.read(mot).net }),
      m = g.m,
      k =
        o.k ||
        max(0.4, min((w - 6) / (m.net ? min(16, 2 * m.w) : m.w + 1), (h - 6) / (m.net ? min(13, 2 * m.h) : m.h + 1))),
      e = k > 2.6 ? 0.5 : k < 2 ? -0.3 : 0;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = b;
    x.fillRect(0, 0, w, h);
    x.fillStyle = a;
    const n = Math.ceil(w / k / 2) + 1,
      r = Math.ceil(h / k / 2) + 1;
    for (let i = -n; i <= n; i++)
      for (let j = -r; j <= r; j++) {
        const u = i + (g.odd[0] ? 0 : 0.5),
          v = j + (g.odd[1] ? 0 : 0.5);
        if (g.up(u, v)) x.fillRect(w / 2 + (u - 0.5) * k + e / 2, h / 2 + (v - 0.5) * k + e / 2, k - e, k - e);
      }
  }
  function weaveIt(mot, once) {
    // a motif for the chosen shape, or for the brush; words and pictures get a panel of their own when nothing is chosen
    settle();
    said = '';
    if (aims().some(o => o.mode != 'graph')) {
      for (const o of aims()) {
        if (o.mode == 'graph') continue;
        const q = { ...clothe(o, 'motif'), mot };
        if (once) q.once = true;
        else delete q.once;
        if (o.pat == 'motif' && o.cell && o.mot == mot) q.cell = o.cell;
        for (const k in o) if (!(k in q)) delete o[k];
        Object.assign(o, q);
      }
      U.mot = mot;
      if (playing) done();
      build();
      commit();
      dock();
      pop();
      if (tuned()) panel();
      ask();
      return;
    }
    Object.assign(U, { mode: 'area', pat: 'motif', mot, once: !!once });
    open_ = '';
    if (!/draw|stamp|dots/.test(U.tool)) U.tool = 'draw';
    if (once) {
      const m = MO.read(mot),
        e = max(5, 0.42 * m.h),
        mw = m.w + e,
        mh = m.h + e,
        l = W < 760 ? 40 : 0,
        k = min((0.8 * (W - l)) / V.k / mw, (0.5 * H) / V.k / mh, 22),
        c = [((W + l) / 2 - V.x) / V.k, (H / 2 - V.y) / V.k],
        x = (mw * k) / 2,
        y = (mh * k) / 2;
      U.met = true;
      quiet();
      put(
        make(
          'stamp',
          [
            [c[0] - x, c[1] - y, 1],
            [c[0] + x, c[1] - y, 1],
            [c[0] + x, c[1] + y, 1],
            [c[0] - x, c[1] + y, 1],
          ],
          true,
        ),
      );
      if (D.o.length) choose(D.o[D.o.length - 1]);
    }
    marks();
    dock();
    pop();
    if (tuned()) panel();
    keep();
    told = '';
    hello();
    ask();
  }
  function letters(text) {
    // words in any script, drawn large and read off as threads
    const c = document.createElement('canvas'),
      x = c.getContext('2d', { willReadFrequently: true }),
      font = n => `700 ${n}px "IBM Plex Sans","Noto Sans Thai","Leelawadee UI",Thonburi,"Noto Sans",sans-serif`;
    let n = 30;
    for (let g = 0; g < 4; g++) {
      x.font = font(n);
      const w = x.measureText(text).width;
      if (w <= MO.MOST - 6) break;
      n = floor((n * (MO.MOST - 6)) / w);
    }
    if (n < 11) return null;
    c.width = MO.MOST + 20;
    c.height = 3 * n + 4;
    x.font = font(n);
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    x.fillText(text, c.width / 2, c.height / 2);
    const px = x.getImageData(0, 0, c.width, c.height).data,
      on = (i, j) => px[4 * (j * c.width + i) + 3] > 120;
    let b = [c.width, c.height, -1, -1];
    for (let j = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++) if (on(i, j)) b = [min(b[0], i), min(b[1], j), max(b[2], i), max(b[3], j)];
    if (b[2] - b[0] < 2 || b[2] - b[0] >= MO.MOST || b[3] - b[1] >= MO.MOST) return null;
    return MO.write(
      Array.from({ length: b[3] - b[1] + 1 }, (_, j) =>
        Array.from({ length: b[2] - b[0] + 1 }, (_, i) => (on(b[0] + i, b[1] + j) ? '#' : '.')).join(''),
      ),
    );
  }
  const themesTab = () => {
    const f = FEASTS.find(f => f.id == feast) || FEASTS[0];
    return `<div class="chips" role="group" aria-label="Occasions">${FEASTS.map(q => `<button type="button" data-feast="${q.id}" aria-pressed="${q == f}">${esc(q.name)}</button>`).join('')}</div>
<div class="wear">${f.themes.map((t, i) => `<button type="button" data-theme="${f.id}:${i}" aria-pressed="${wears(t)}">${swatch('n4', 108, 62, ` data-theme-pic="${f.id}:${i}"`)}<span>${esc(t.name)}</span></button>`).join('')}</div>
<div class="row"><button type="button" data-do="photo">Colours from a picture</button><button type="button" data-do="shuffle">Shuffle</button></div>${said ? `<p class="note" role="status">${esc(said)}</p>` : ''}`;
  };
  /* ribbons: each one a pair of colours and a print */
  function ribbonsTab() {
    const o = mine(),
      C = inks(),
      own_ = ownOf(o),
      t = target(),
      [a, b, p] = halves(t.c),
      second = b || CO.mates(a)[0][1],
      pick_ = (c, on, more, label) =>
        `<button type="button" ${more} aria-pressed="${on}" aria-label="${label}">${strip(c)}</button>`,
      print = p == 'plain' ? 'stripe' : p;
    const editor = `<div class="pair">${well('data-ink="a"', a, 'Main colour')}<button type="button" class="sq" data-do="swap" aria-label="Swap the two colours"${b ? '' : ' disabled'}>${svg('M4 9h14l-4-4M20 15H6l4 4')}</button>${well('data-ink="b"', second, 'Second colour', b ? '' : ' data-off')}<span class="gap"></span>${t.o || C.length > 1 ? `<button type="button" data-do="fewer">Remove</button>` : ''}</div>
<div><p class="lab">Second colours that suit it</p><div class="mates">${CO.mates(a)
      .map(
        ([n, d]) =>
          `<button type="button" data-mate="${d}" aria-pressed="${b == d}" aria-label="${n}" title="${n}"><i style="background:${a}"></i><i style="background:${d}"></i></button>`,
      )
      .join('')}</div></div>
<div><p class="lab">Print</p><div class="prints">${PR.LIST.map(([k, n]) => `<button type="button" data-print="${k}" aria-pressed="${p == k}" aria-label="${n}" title="${n}">${strip(PR.make(a, second, k), 66, 40, 25)}</button>`).join('')}</div></div>`;
    const own1 =
      !o || o.mode == 'hole' || o.mode == 'graph'
        ? ''
        : `<h2>${sel ? (also.length ? 'These shapes' : 'This shape') : 'The next stroke'}</h2><div class="strips mine"><button type="button" class="as" data-own="" aria-pressed="${o.col === '' || o.col == null}">As the page</button>${C.map((c, i) => pick_(c, o.col === c, `data-own="${c}"`, `Ribbon ${i + 1} of the page`)).join('')}${own_ ? pick_(own_, true, `data-own="${own_}"`, 'Its own ribbon') : ''}<button type="button" data-own="new" class="add" aria-label="Its own ribbon">${PLUS}</button></div>${t.o ? editor : ''}`;
    return `${sel || t.o ? own1 : ''}<h2>${sel || t.o ? 'Ribbons of the page' : 'Ribbons'}</h2><div class="strips page">${C.map((c, i) => pick_(c, !t.o && i == t.i, `data-rib="${i}"`, `Ribbon ${i + 1}`)).join('')}${C.length < FULL ? `<button type="button" data-do="more" class="add" aria-label="Add a ribbon">${PLUS}</button>` : ''}</div>${t.o ? '' : editor}
<div><p class="lab">New ribbons that go with this colour</p><div class="wrap rules">${CO.RULES.map(([k, n]) => `<button type="button" data-rule="${k}">${dots3(CO.partners(a, k, D.gr).slice(0, 4))}${n}</button>`).join('')}${C.length > 1 ? '<button type="button" data-do="shuffle">Shuffle the order</button>' : ''}</div></div>${sel || t.o ? '' : own1}`;
  }
  /* the ground: its colour, a print on it, the outline, and how wide a ribbon is */
  const groundTab = () => {
    const g = PR.paper(D.gp),
      line = style().ink,
      d = min(2, devicePixelRatio || 1);
    return `<div class="own"><div><p class="lab">Ground</p>${well('data-col="gr"', D.gr, 'Colour of the ground')}</div>${g ? `<div><p class="lab">Print</p>${well('data-col="gp"', g.c, 'Colour of the print on the ground')}</div>` : ''}<div><p class="lab">Outline</p>${well('data-col="edge"', line, 'Colour of the outline')}</div>${D.edge ? '<button type="button" data-set="edge" data-v="&#34;&#34;">Outline by itself</button>' : ''}</div>
<div><p class="lab">Print on the ground</p><div class="papers"><button type="button" data-paper="" aria-pressed="${!g}"><i style="background:${D.gr}"></i><span>None</span></button>${PR.GROUNDS.map(([k, n]) => `<button type="button" data-paper="${k}" aria-pressed="${!!g && g.p == k}"><canvas data-tile="${k}" data-c="${CO.hush(D.gr, 2)}" width="${68 * d}" height="${42 * d}" style="width:68px;height:42px" aria-hidden="true"></canvas><span>${n}</span></button>`).join('')}</div></div>
<div><p class="lab">Ribbon</p>${looks()}</div>${Z.ins == 'draw' ? `<details${U.fold2 ? ' open' : ''} data-fold2><summary>Exact width</summary><div>${sl('look.w', 'Width', 3, 58, D.look.w)}${sl('look.b', 'Outline', 0, 12, D.look.b)}${sl('look.g', 'Gap at crossings', 0, 14, D.look.g)}</div></details>` : ''}`;
  };
  const looks = () =>
    seg(
      'look',
      LOOKS.map(([t], n) => [n, t]),
      LOOKS.findIndex(([, l]) => ['w', 'b', 'g', 'hollow'].every(k => (l[k] || 0) == (D.look[k] || 0))),
    );
  const petals = (n, m) => {
    const one = 'M0-.12C.34-.3.42-.62.12-.95',
      t = [];
    for (let i = 0; i < n; i++)
      for (const f of m ? [1, -1] : [1])
        t.push(`<path d="${one}" transform="rotate(${(i * 360) / n}) scale(${f} 1)"/>`);
    return `<svg viewBox="-1.1 -1.1 2.2 2.2" class="petal" aria-hidden="true">${t.join('')}</svg>`;
  };
  function show(what) {
    // from a key or a button: the step where it is found
    if (film) filming(false);
    if (Z.ins == 'draw') {
      if (what == 'mirror') {
        if (here.draw != 'draw' || !/line|fill/.test(toolNow())) setTool('line');
        mirrors = !mirrors;
        dock();
      } else if (what == 'colour') goStep(here.draw == 'colour' ? 'draw' : 'colour');
      return;
    }
    if (narrow.matches && sheet) {
      sheet = false;
      panel();
    }
    open_ = open_ == what ? '' : what;
    pop();
  }
  function bigger(f) {
    const c = clamp((sel ? sizeOf(sel) : cellOf()) * f, 12, 96);
    sizing = performance.now() + 700;
    if (sel) set('size', c);
    else {
      U.cell = abs(c - D.cell) < 0.5 ? 0 : c;
      keep();
    }
    dock();
    ask();
  }
  const filming = on => {
    settle();
    film = on;
    if (on) {
      sel = null;
      also = [];
      nodes = false;
      open_ = '';
      pop();
    }
    document.body.classList.toggle('film', on);
    $('film_').innerHTML = on
      ? sl('sec', 'Length', 3, 30, D.sec, ' s') +
        ck('steps', 'Show how it is built first', D.steps) +
        ck('tog', 'All ribbons at once', D.tog)
      : '';
    dock();
    hello();
    told = '';
    if (on) play(0);
    else {
      $('hint').textContent = '';
      done();
    }
  };

  /* ---------- an empty page: a hand that is not there shows what drawing does, until a real one comes ---------- */
  const DEMO = [
    ['n4', t => [-190 + 380 * t - 78 * sin(6 * Math.PI * t), 50 - (118 * (1 - cos(6 * Math.PI * t))) / 2], false],
    [
      'free',
      t => {
        const a = TAU * t;
        return [180 * sin(a) ** 3, -(141 * cos(a) - 55 * cos(2 * a) - 22 * cos(3 * a) - 11 * cos(4 * a)) - 10];
      },
      true,
    ],
    ['star8', t => [-175 + 350 * t, -70 * sin(2.2 * Math.PI * t)], false],
  ];
  let demo = null;
  function hello() {
    const on = Z.ins == 'draw' && !D.o.length && !act && !film;
    $('hello').hidden = !on;
    $('zoom').hidden = on;
    if (on && !U.met && !calm && !demo) {
      demo = { i: 0, t: performance.now(), at: 0 };
      ask();
    }
    if (!on && demo) quiet();
  }
  function quiet() {
    demo = null;
    over = null;
    hand = [];
  }
  function ghost(t) {
    if (!demo || document.querySelector('dialog[open]')) {
      if (demo) setTimeout(ask, 400);
      return;
    }
    const [key, f, ring_] = DEMO[demo.i],
      s = (t - demo.t) / 1000,
      u = clamp(s / 2.6, 0, 1),
      e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u),
      left_ = 5.4 - s;
    if (left_ <= 0) {
      demo = { i: (demo.i + 1) % DEMO.length, t, at: 0 };
      over = null;
      ask();
      return;
    }
    if (t > demo.at && !(demo.full && u >= 1)) {
      const n = max(3, round(70 * e)),
        raw = Array.from({ length: n }, (_, i) => f((e * i) / (n - 1))),
        P = K.fit(raw),
        shut = ring_ && u >= 1,
        o = {
          ...clothe(
            {
              id: -1,
              kind: 'pen',
              mode: 'line',
              n: 4,
              lay: 1,
              order: 40,
              pq: '4,5',
              sym: 1,
              mir: false,
              cell: 0,
              col: '',
              ang: 0,
              rot: 0,
              pts: P.pts,
              closed: shut,
            },
            key,
          ),
          fit: true,
          closed: shut,
          tone: 0,
        };
      if (shut) delete o.r;
      const a = performance.now();
      if (P.pts.length > 1) aside([o]);
      demo.at = performance.now() + max(16, (performance.now() - a) * 1.2);
      demo.tip = u < 1 ? raw[n - 1] : null;
      demo.full = u >= 1;
    }
    if (over) over.alpha = 0.62 * clamp(left_ / 0.7, 0, 1);
    ask();
  }

  /* ---------- surprise: an empty page gets a drawing, a full one new cloth and new colours ---------- */
  const feastly = () => {
      const L = SEASON ? ST.LIST.filter(l => l[3] == SEASON.id).map(l => l[0]) : [];
      return L.length && Math.random() < 0.6 ? L : null;
    },
    thread = () =>
      pick(
        SEASON && SEASON.id == 'xmas'
          ? ['flake', 'flake', 'rose', 'tree', 'deer', 'star', 'heart', 'gift']
          : MO.LIST.map(l => l[0]),
      ); // what a surprise is made of in season
  const pick = L => L[floor(Math.random() * L.length)],
    between = (a, b) => a + (b - a) * Math.random(),
    CLOTH = [
      'free',
      'free',
      'motif',
      'free',
      'star8',
      'star6',
      'basket',
      'kagome',
      'hyp',
      'dia',
      'ring',
      'star12',
      'rosette',
      'spiral',
      'tri',
    ];
  function invent() {
    const o = [],
      add = q =>
        o.push({
          id: nid++,
          kind: 'lab',
          mode: 'line',
          n: 4,
          pat: 'free',
          lay: 1,
          order: 40,
          pq: '4,5',
          closed: true,
          sym: 1,
          mir: false,
          cell: 0,
          col: '',
          ang: 0,
          rot: 0,
          fit: true,
          tone: o.length,
          mot: thread(),
          ...q,
        }),
      kind = Math.random(),
      n = pick([3, 4, 5, 6, 6, 7, 8, 8]);
    if (kind < 0.45) {
      // a rosette: something in the middle, petals round it, a ring to hold them
      const r = between(80, 125),
        a = between(0.5, 1.1),
        R = between(250, 300),
        petal = pick([0, 1, 2]),
        leaf = [
          [0, -r * 0.72],
          [R * 0.3 * a, -(r + R) * 0.52],
          [0, -R],
        ];
      if (petal == 0)
        add({
          sym: n,
          pts: [
            [0, -r * 0.72, 1],
            [R * 0.36 * a, -(r + R) * 0.5],
            [0, -R, 1],
            [-R * 0.36 * a, -(r + R) * 0.5],
          ],
          n: pick([1, 2, 2]),
        });
      else if (petal == 1) add({ sym: n, mir: true, closed: false, pts: leaf, n: 2 });
      else
        add({
          sym: n,
          mode: 'area',
          pat: pick(['free', 'free', 'spiral', 'star6']),
          pts: [
            [0, -r * 1.25, 1],
            [R * 0.3 * a, -(r + R) * 0.56],
            [0, -R, 1],
            [-R * 0.3 * a, -(r + R) * 0.56],
          ],
        });
      if (petal != 2 || Math.random() < 0.5)
        add({ pts: ST.at('circle', [0, 0], petal == 2 ? R + 46 : (r + R) * 0.5), n: pick([1, 2, 3, 4]) });
      add({
        mode: 'area',
        pat: pick(CLOTH),
        pts: ST.at(pick(['circle', 'hexagon', 'burst', 'flower', 'star']), [0, 0], r),
      });
    } else if (kind < 0.75) {
      // one figure, filled, in a frame
      const k = pick([
          'heart',
          'cat',
          'elephant',
          'butterfly',
          'bird',
          'fish',
          'tree',
          'lotus',
          'flower',
          'moon',
          'leaf',
          'star',
        ]),
        f = Math.random() < 0.55;
      add({
        mode: 'area',
        pat: pick(CLOTH.filter(c => c != 'hyp' && c != 'ring')),
        pts: ST.at(k, [0, 0], f ? 185 : 250),
      });
      if (f) add({ pts: ST.at(pick(['circle', 'circle', 'hexagon']), [0, 0], 290), n: pick([2, 4, 4, 6]) });
    } else {
      // a free line, turned round the middle until it closes a figure
      const m = Math.random() < 0.5,
        R = between(230, 290),
        P = [];
      let g = -TAU / 4;
      for (let i = 0; i < 5; i++) {
        const q = (i + 0.5) / 5,
          r = R * (0.22 + 0.78 * q);
        g += ((between(-1, 1) * TAU) / n) * 0.55;
        P.push([r * cos(g), r * sin(g)]);
      }
      const thin = Math.random() < 0.5;
      add(
        thin
          ? { n: 1, loose: true, closed: false, sym: n, mir: m, pts: P }
          : {
              mode: 'area',
              kind: 'paint',
              pat: pick(['free', 'free', 'kagome', 'basket', 'star6']),
              r: between(26, 44),
              closed: false,
              sym: n,
              mir: m,
              pts: P,
            },
      );
      add({
        pts: ST.at('circle', [0, 0], R * between(0.5, 0.78)),
        n: thin ? pick([1, 2, 4]) : pick([2, 4]),
        top: true,
      });
      if (thin) add({ pts: ST.at('circle', [0, 0], R * 0.98), n: pick([2, 4]) });
    }
    return o;
  }
  function surprise() {
    settle();
    if (film) filming(false);
    const full = D.o.length > 0;
    let t;
    do t = pick(SEASON && Math.random() < 0.55 ? SEASON.themes : THEMES);
    while (t.gr == D.gr);
    Object.assign(D, { gr: t.gr, mix: t.mix.slice(), one: '', gp: t.gp, edge: t.edge || '' });
    roomy();
    if (sel) choose(null);
    if (!full) {
      U.met = true;
      quiet();
      for (let g = 0; g < 6; g++) {
        D.o = invent();
        build();
        if (pic.count[1] > 12 && D.o.every(there)) break;
      }
    } else {
      const same = new Map();
      for (const o of D.o) {
        const old = keyOf(o);
        if (!old || old == 'hole') continue;
        if (!same.has(old))
          same.set(
            old,
            o.mode == 'line' ? 'n' + pick([1, 2, 4, 4, 6].filter(n => n != o.n)) : pick(CLOTH.filter(c => c != o.pat)),
          );
        const q = clothe(o, same.get(old));
        if (q.pat == 'motif') q.mot = thread();
        for (const k in o) if (!(k in q)) delete o[k];
        Object.assign(o, q, { col: '' });
      }
    }
    done();
    build();
    commit();
    if (!full) fit();
    if (tuned()) panel();
    pop();
    dock();
    hello();
    if (!calm && !full) play(0);
  }

  /* ---------- samples: every brush as a piece of the cloth it makes, cut with pinking shears, in the colours of the page ---------- */
  const little = new Map();
  let turnOf = 0;
  const CUTS = {
    n1: 26,
    n2: 24,
    n4: 15,
    n6: 12.5,
    n8: 11,
    free: 15,
    sq: 15,
    dia: 15,
    tri: 18,
    hexa: 18,
    ring: 14,
    basket: 13,
    kagome: 16,
    star6: 17,
    star8: 19,
    star12: 15,
    rosette: 17,
    spiral: 13,
    maze: 11,
    hyp: 26,
    hole: 13,
  };
  function sample(k, w, h, d, look) {
    const key = [k, w, h, d, JSON.stringify(look)].join('|');
    if (little.has(key)) return little.get(key);
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      P0 = k == 'motif' && document.createElement('canvas'),
      M = [w / 2, h / 2],
      cell = CUTS[k] * (look.big || 1),
      big = [
        [-26, -24, 1],
        [w + 26, -24, 1],
        [w + 26, h + 24, 1],
        [-26, h + 24, 1],
      ],
      tall = [
        [M[0], -60],
        [M[0], h + 60],
      ],
      flat = [
        [-60, M[1]],
        [w + 60, M[1]],
      ],
      base = {
        id: 1,
        sym: 1,
        mir: false,
        lay: 1,
        order: 40,
        pq: '4,5',
        col: '',
        ang: 0,
        rot: 0,
        cell,
        closed: true,
        n: 4,
        pat: 'free',
        mode: 'area',
        pts: big,
      };
    c.width = w * d;
    c.height = h * d;
    if (P0) {
      P0.width = c.width;
      P0.height = c.height;
      P0.style.width = w + 'px';
      threads(P0, look.mot, ...duo(look.c[0]), MO.read(look.mot).net ? { k: 4 } : {});
    }
    const o =
      k == 'motif'
        ? []
        : k == 'n1'
          ? [
              {
                ...base,
                mode: 'line',
                n: 1,
                closed: false,
                loose: true,
                pts: [
                  [M[0] - 9, -20],
                  [M[0] - 10, 6],
                  [M[0] + 13, 24],
                  [M[0] + 9, 41],
                  [M[0] - 9, 41],
                  [M[0] - 13, 24],
                  [M[0] + 10, 6],
                  [M[0] + 9, -20],
                ].map(([a, b]) => [a, b - 2]),
              },
            ]
          : k[0] == 'n'
            ? [{ ...base, mode: 'line', n: +k[1], closed: false, pts: w > h ? flat : tall }]
            : k == 'hole'
              ? [base, { ...base, id: 2, mode: 'hole', pts: ST.at('circle', M, 17) }]
              : k == 'ring'
                ? [{ ...base, pat: k, pts: ST.at('circle', M, 48) }]
                : k == 'free'
                  ? [{ ...base, pts: ST.at('cloud', [M[0] + 12, M[1] + 6], 78) }]
                  : [{ ...base, pat: k }];
    const g = SH.weave({ ...drawFresh(), cell, o }),
      st = {
        w: look.w / 100,
        b: look.b / 100,
        g: look.g / 100,
        colors: look.hollow ? [look.gr] : look.c,
        ink: look.hollow ? tint(look.c[0]) : look.edge || (lum(look.gr) > 0.4 ? '#14242b' : dark(look.gr, 0.5)),
        bg: look.gr,
      },
      B = g.bent.map(q => P3.bands(SF.split(q.strands), st, q.unit)),
      P = g.parts.length ? K.stack(g.parts.map(p => K.plan(p.knot, p.cell, st))) : null,
      l = document.createElement('canvas'),
      y = l.getContext('2d');
    l.width = c.width;
    l.height = c.height;
    y.setTransform(d, 0, 0, d, 0, 0);
    for (const b of B) P3.paintBands(y, b, null, d);
    if (P) K.paint(y, P, null);
    if (P0) {
      y.setTransform(1, 0, 0, 1, 0, 0);
      y.drawImage(P0, 0, 0);
    }
    x.setTransform(d, 0, 0, d, 0, 0);
    x.beginPath();
    const z = w / 9,
      e = 3.4;
    x.moveTo(0, e);
    for (let i = 0; i < 9; i++) {
      x.lineTo((i + 0.5) * z, 0);
      x.lineTo((i + 1) * z, e);
    }
    x.lineTo(w, h - e);
    for (let i = 9; i > 0; i--) {
      x.lineTo((i - 0.5) * z, h);
      x.lineTo((i - 1) * z, h - e);
    }
    x.closePath();
    x.fillStyle = look.gr;
    x.fill();
    x.save();
    x.clip();
    {
      const g = PR.paper(look.gp);
      if (g) {
        const { T, L } = PR.tile(g.p),
          f = 0.5;
        x.fillStyle = g.c;
        for (let i = 0; i * T * f < w; i++)
          for (let j = 0; j * T * f < h; j++) {
            x.save();
            x.translate(i * T * f, j * T * f);
            x.scale(f, f);
            shapesOf(x, L);
            x.restore();
          }
      }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(l, 0, 0);
    x.restore();
    little.set(key, c);
    if (little.size > 260) little.delete(little.keys().next().value);
    return c;
  }
  function samples() {
    // drawn a few at a time, so that nothing has to wait for them
    if (Z.ins == 'chart') {
      ++turnOf;
      const L = [...$('opts').querySelectorAll('canvas')];
      for (const c of L) if (c.dataset.mots) threads(c, c.dataset.mots, D.cols[1], D.cols[0]);
      craft.pictures(L);
      return;
    }
    const me = ++turnOf,
      all = [...$('pop').querySelectorAll('canvas'), ...$('opts').querySelectorAll('canvas')].filter(
        c => c.offsetParent,
      ),
      L = all.filter(c => c.dataset.m),
      o = mine() || {},
      base = {
        ...D.look,
        gr: D.gr,
        edge: D.edge,
        mot: o.mot || U.mot,
        c: typeof o.col == 'string' && o.col ? [o.col] : typeof o.col == 'number' ? PAL[o.col % PAL.length] : inks(),
      };
    all.forEach(c => {
      const m = c.dataset;
      if (m.strip) ribbon(c);
      else if (m.tile) sheetOf(c);
      else if (m.mots) threads(c, m.mots, ...duo(base.c[0]));
    });
    const what = c => {
        if (c.dataset.themePic) {
          const [f, i] = c.dataset.themePic.split(':'),
            t = FEASTS.find(q => q.id == f).themes[i];
          return {
            ...(t.mix.some(PR.of) ? LOOK.Wide : LOOK.Ribbon),
            gr: t.gr,
            gp: t.gp,
            edge: t.edge,
            c: t.mix,
            big: 1.75,
          };
        }
        return base;
      },
      draw = c => {
        const look = what(c),
          k = c.dataset.m + JSON.stringify(look);
        if (c.dataset.k == k) return;
        const w = parseFloat(c.style.width),
          h = parseFloat(c.style.height);
        try {
          const q = sample(c.dataset.m, w, h, c.width / w, look),
            x = c.getContext('2d');
          x.clearRect(0, 0, c.width, c.height);
          x.drawImage(q, 0, 0);
          c.dataset.k = k;
        } catch (e) {
          /* a picture less */
        }
      };
    const todo = L.filter(c => {
        const w = parseFloat(c.style.width);
        if (!little.has([c.dataset.m, w, parseFloat(c.style.height), c.width / w, JSON.stringify(what(c))].join('|')))
          return true;
        draw(c);
        return false;
      }),
      some = () => {
        if (me != turnOf) return;
        const t = performance.now();
        while (todo.length && performance.now() - t < 12) draw(todo.shift());
        if (todo.length) setTimeout(some, 0);
      };
    setTimeout(some, 0);
  }
  function ribbon(c) {
    // one straight piece of a ribbon, on the ground of the page
    const d = c.width / parseFloat(c.style.width),
      w = c.width / d,
      h = c.height / d,
      x = c.getContext('2d'),
      v = c.dataset.strip,
      q = PR.of(v),
      W = +c.dataset.w,
      m = h / 2,
      hollow = D.look.hollow;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = D.gr;
    x.fillRect(0, 0, w, h);
    x.fillStyle = hollow ? tint(v) : style().ink;
    x.fillRect(0, m - W / 2 - 2, w, W + 4);
    x.fillStyle = hollow ? D.gr : tint(v);
    x.fillRect(0, m - W / 2, w, W);
    if (!q || hollow) return;
    x.save();
    x.beginPath();
    x.rect(0, m - W / 2, w, W);
    x.clip();
    x.fillStyle = q.d;
    shapesOf(
      x,
      PR.lay(q.p, W, w, false).map(z => z.P.map(([s, t]) => [s, m + (t * W) / 2])),
    );
    x.restore();
  }
  function sheetOf(c) {
    const d = c.width / parseFloat(c.style.width),
      x = c.getContext('2d'),
      { T, L } = PR.tile(c.dataset.tile),
      k = T > 100 ? 0.42 : 0.55,
      w = c.width / d / k,
      h = c.height / d / k;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = D.gr;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = c.dataset.c;
    for (let i = 0; i * T < w; i++)
      for (let j = 0; j * T < h; j++) {
        x.setTransform(d * k, 0, 0, d * k, i * T * d * k, j * T * d * k);
        shapesOf(x, L);
      }
  }

  /* ---------- settings: everything that can be set exactly, out of the way until it is asked for ---------- */
  function adjust(o) {
    const a = o.mode == 'area',
      one = a && ONE.includes(o.pat),
      star = a && STAR[o.pat] && o.pat != 'motif',
      c = sel ? sizeOf(o) : cellOf(),
      mixed = sel && o.mode != 'hole' && D.o.some(q => q != o && q.mode != 'hole' && abs(sizeOf(q) - c) > 0.01);
    if (o.mode == 'graph')
      return (
        '<p class="note">A graph from a lesson or from Grammar. Its dots can be moved one by one.</p>' +
        (sel ? sl('size', 'Size', 12, 96, round(c)) : '')
      );
    return `${sl('size', 'Size', 12, 96, round(c))}${mixed ? `<p class="note">Shapes of one size are woven together. Shapes of different size lie on one another.</p>${o.cell ? '<button type="button" data-do="same">Same size as the page</button>' : ''}` : ''}
${o.mode == 'line' ? sl('n', 'Strands', 1, 10, o.n) : ''}${o.mode != 'line' && (!sel || o.r) ? sl('span', 'Width of a stroke', 1.6, 9, o.r ? (2 * o.r) / c : 2 * U.wide, ' cells', 0.2) : ''}${sel && o.mode == 'line' && o.n > 1 ? ck('top', 'Lie on top of what it crosses', o.top) : ''}
${star ? sl('ang', 'Contact angle', 25, 80, o.ang || STAR[o.pat][1], '°', 0.5) : ''}${a && !one && !/hyp|ring|free/.test(o.pat) ? sl('rot', 'Turn the pattern', -90, 90, o.rot, '°') : ''}
${
  one
    ? `<div><p class="lab">Woven from</p>${seg(
        'lay',
        [
          [1, 'One strand'],
          [2, 'Two'],
          [3, 'Three'],
          [4, 'Four'],
        ],
        o.lay,
      )}</div>${o.pat == 'maze' ? sl('order', 'Follow the outline', 0, 100, o.order, '%') : ''}`
    : a && o.pat == 'hyp'
      ? `<div><p class="lab">Tiles: sides, and how many meet</p>${seg(
          'pq',
          PQ.map(p => [p, p.replace(',', ' · ')]),
          o.pq,
        )}</div>`
      : ''
}
${a && o.pat == 'motif' ? ck('once', 'Show it once, in the middle', o.once) + ck('hold', 'Hold every thread, as a loom has to', o.hold) : ''}
${o.mode == 'line' && o.n > 2 && o.n % 2 ? '<p class="note">Odd numbers work on closed loops that cross nothing else; elsewhere one strand is added.</p>' : ''}${sel ? sl('sym', 'Repeat round the centre', 1, 12, o.sym, '×') + ck('mir', 'Mirror left to right', o.mir) : ''}`;
  }
  function drawPanel() {
    const o = sel || U;
    return `<section>${adjust(o)}</section>
<section><h2>Everything on the page</h2>${sl('cell', 'Size', 18, 90, round(D.cell))}${sl('gaps', 'Open crossings', 0, 100, D.gaps, '%')}${D.gaps || D.o.some(o => o.pat == 'maze' && o.mode == 'area') ? '<button type="button" data-do="dice">Shuffle</button>' : ''}${ck('single', 'Join everything into one strand', D.single)}${sl('point', 'Pointed corners', 0, 100, D.point, '%')}${ck('tip', 'Taper the ends of lines', D.tip)}${D.walls.length ? `<button type="button" data-do="unwall">Close ${D.walls.length} crossing${D.walls.length == 1 ? '' : 's'} opened by hand</button>` : ''}</section>
<section><h2>Exact tools</h2><div class="wrap"><button type="button" data-tool="dots">Draw point by point</button><button type="button" data-tool="flip">Open a crossing</button></div>${ck('curve', 'Curve through the points', U.curve)}${ck('show', 'Show the graph under the weave', U.show)}</section>
${pic.facts.length ? `<section id="fs"><h2>Checked on this drawing</h2>${factList(pic.facts)}</section>` : ''}`;
  }
  function panel() {
    const L = D.look,
      i = Z.ins,
      on = tuned(),
      y = $('panel').scrollTop,
      moves = {
        weave: 'Turn or travel at the end',
        ropes: 'Let the waves move at the end',
        knots: 'Turn it at the end',
        splines: 'Sweep α at the end',
      }[i],
      tells = {
        draw: 'Show shape, graph and crossings first',
        weave: 'Show tiles and crossings first',
        grammar: 'Show each rule first',
      }[i];
    document.body.classList.toggle('tuned', on);
    $('tune').setAttribute('aria-pressed', on);
    $('panel').hidden = !on;
    if (!on) {
      $('panel').innerHTML = '';
      return;
    }
    if (STEPS[i]) return;
    $('panel').innerHTML =
      `<button type="button" id="shut">Close settings</button>${i == 'draw' ? drawPanel() : `<section><h2>${INS[i].tip}</h2>${INS[i].controls(D).map(control).join('')}</section>`}${i == 'splines' ? '<section><h2>Log-curvature graph</h2><canvas id="lcg" aria-label="Log-curvature graph of the curve"></canvas><p class="note">One column for each piece. Across: the logarithm of the radius of bending. Up: the logarithm of the length spent at each radius. Here every piece is a straight line, and its slope is α.</p></section>' : ''}
${pic.facts.length ? `<section id="fs"><h2>Checked on this drawing</h2>${factList(pic.facts)}</section>` : ''}
<section><h2>Ribbon</h2>${i == 'draw' ? '' : looks()}${sl('look.w', 'Width', 3, 58, L.w)}${sl('look.b', 'Outline', 0, 12, L.b)}${sl('look.g', 'Gap at crossings', 0, 14, L.g)}${i == 'draw' ? '' : '<button type="button" data-open="colour">Colours and themes</button>'}</section>
<section><h2>Animation</h2>${sl('sec', 'Length', 3, 30, D.sec, ' s')}${tells ? ck('steps', tells, D.steps) : ''}${moves && (i != 'weave' || pic.turns) && (i != 'knots' || pic.kind == 'space') ? ck('spin', moves, D.spin) : ''}${ck('tog', 'Draw all strands at once', D.tog)}${i == 'splines' ? ck('auto', 'Play as soon as something is drawn', D.auto) : ''}${i == 'draw' || i == 'weave' || i == 'grammar' ? ck('show', i == 'weave' ? 'Keep the tiles in view' : 'Keep the graph in view', U.show) : ''}</section>
${i == 'draw' ? '' : '<section><button type="button" data-do="reset">Back to the first settings</button></section>'}`;
    $('panel').scrollTop = y;
    if (i == 'splines') graph();
  }
  function graph() {
    // the log-curvature graph of a spline, one column for each piece, all to one scale
    const c = $('lcg');
    if (!c) return;
    const d = devicePixelRatio || 1,
      w = c.clientWidth || 280,
      h = 150,
      g = c.getContext('2d'),
      L = (pic.graph || []).filter(l => l.length > 3).slice(0, 12);
    c.width = w * d;
    c.height = h * d;
    g.scale(d, d);
    g.font = '13px "IBM Plex Sans",sans-serif';
    g.fillStyle = '#b4cbc8';
    if (!L.length) {
      g.fillText(pic.error ? '' : 'Every piece here is a circle or turns both ways.', 12, 80);
      return;
    }
    const span = l => [
        min(...l.map(p => p[0])),
        max(...l.map(p => p[0])),
        min(...l.map(p => p[1])),
        max(...l.map(p => p[1])),
      ],
      S = L.map(span),
      cw = w / L.length,
      k = min(...S.map(s => min((cw - 14) / max(0.05, s[1] - s[0]), (h - 52) / max(0.05, s[3] - s[2]))));
    L.forEach((l, i) => {
      const s = S[i],
        x0 = cw * (i + 0.5),
        y0 = h / 2 + 10,
        X = x => x0 + (x - (s[0] + s[1]) / 2) * k,
        Y = y => y0 - (y - (s[2] + s[3]) / 2) * k;
      g.save();
      g.beginPath();
      g.rect(cw * i + 1, 26, cw - 2, h - 28);
      g.clip();
      g.strokeStyle = '#24545b';
      g.lineWidth = 1;
      g.beginPath();
      for (let z = -9; z < 10; z++) {
        g.moveTo(x0 - cw, y0 + D.al * cw + z * 30);
        g.lineTo(x0 + cw, y0 - D.al * cw + z * 30);
      }
      g.stroke();
      g.restore();
      g.strokeStyle = l.own === false ? '#e3b04b' : '#ff7a5c';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      l.forEach(p => g.lineTo(X(p[0]), Y(p[1])));
      g.stroke();
    });
    g.fillText(`thin lines: slope ${shown(D.al)}`, 10, 18);
  }
  const OBJ = ['n', 'sym', 'mir', 'lay', 'order', 'pq', 'size', 'span', 'top', 'col', 'ang', 'rot', 'once', 'hold'],
    BASE = Object.keys(COMMON());
  function set(key, v, live_) {
    settle();
    const dr = Z.ins == 'draw',
      o = dr && OBJ.includes(key) ? sel || U : key != 'cell' && key in U ? U : D;
    if (!dr && !key.startsWith('look') && !BASE.includes(key) && !(key in U)) {
      const q = { ...D, ...INS[Z.ins].clean(putIn(D, key, v)) };
      if (Z.ins == 'weave' && /^(geo|model|ball)$/.test(key)) q.M = null;
      if (Z.ins == 'knots' && key == 'kind') q.M = null;
      const was = Z.ins == 'weave' ? D.geo + D.flat : D.kind + D.view + D.bend;
      D = q;
      Z.at[Z.ins] = D;
      if (!playing) clock = D.sec;
      else done();
      build(null, live_);
      const is = Z.ins == 'weave' ? D.geo + D.flat : D.kind + D.view + D.bend;
      if (!live_) {
        commit();
        panel();
        picks();
      } else checked();
      if (was != is || Z.ins == 'grammar' || Z.ins == 'ropes' || Z.ins == 'knots') fit();
      return;
    }
    const was_ = D.gp;
    if (key.startsWith('look.')) D.look[key.slice(5)] = v;
    else if (key == 'look') D.look = { ...LOOKS[v][1] };
    else if (key == 'size') {
      if (sel && sel.r) sel.r *= v / sizeOf(sel);
      o.cell = v;
    } else if (key == 'span') {
      if (sel) sel.r = (v / 2) * sizeOf(sel);
      else U.wide = v / 2;
    } else {
      if (dr && key == 'cell') {
        const f = v / D.cell;
        for (const q of [...D.o, U]) {
          if (q.cell) q.cell = clamp(q.cell * f, 12, 120);
          if (q.r) q.r *= f;
        }
      }
      o[key] = v;
    }
    if (key == 'sec') D.own = true;
    if (o == sel && key == 'n' && !SH.shut(sel)) sel.loose = v < 2;
    if (dr && key == 'lay' && v > 1 && (sel ? sizeOf(sel) : cellOf()) > 26) {
      const w = [0, 0, 24, 22, 20][v];
      if (sel && sel.r) sel.r *= w / sizeOf(sel);
      o.cell = w;
    } // a plait needs room to turn
    if (key == 'pal' || key == 'one') D.mix = null;
    if (key == 'pal') D.one = '';
    if (key == 'gp' && /^#/.test(v)) D.gp = (PR.paper(was_) || { p: 'snow' }).p + '/' + v;
    if (key == 'gr') {
      if (D.gp) D.gp = PR.paper(D.gp).p + '/' + CO.hush(v);
      if (!live_) {
        if (D.edge && CO.apart(D.edge, v) < 0.1) D.edge = '';
        const was = inks(),
          now = was.map(c => CO.seen(c, v));
        if (now.join() != was.join()) {
          if (follow(was, now)) build();
          D.mix = now;
          D.one = '';
        }
      }
    }
    if (key == 'size') sizing = performance.now() + 700;
    if (o == sel && playing) done();
    if (sel && o == sel)
      for (const q of also) {
        if (key == 'size') {
          if (q.r) q.r *= v / sizeOf(q);
          q.cell = v;
        } else if (!/^(n|span|top|lay)$/.test(key) || q.mode == sel.mode)
          q[key == 'span' ? 'r' : key] = key == 'span' ? (v / 2) * sizeOf(q) : v;
      }
    const draw = (o == sel && !!sel) || (dr && ['cell', 'gaps', 'single', 'point', 'tip'].includes(key));
    if (draw) {
      if (!playing) clock = D.sec;
      if (live_ && load > 60 && o == sel) aside(chosen());
      else build(null, live_);
    } else if (o == D) {
      const full = clock >= D.sec || (key == 'sec' && !playing);
      restyle();
      if (full && !playing) clock = D.sec;
    } else {
      keep();
      ask();
    }
    if (!live_) {
      commit();
      if (tuned()) panel();
      dock();
      pop();
    } else checked();
  }
  function brushTo(key) {
    // another weave for the shapes that are meant, or for whatever is drawn next
    const T = aims().filter(o => o.mode != 'graph');
    said = '';
    if (T.length) {
      for (const o of T) {
        const q = clothe(o, key);
        for (const k in o) if (!(k in q)) delete o[k];
        Object.assign(o, q);
      }
      if (playing) done();
      build();
      commit();
    }
    if (!T.length || (!every && T.length == 1)) {
      if (key[0] == 'n') {
        U.mode = 'line';
        U.n = +key.slice(1);
      } else {
        U.mode = 'area';
        U.pat = key;
        U.ang = 0;
      }
      if (!T.length && !/draw|stamp/.test(U.tool)) U.tool = 'draw';
    }
    group_ = '';
    marks();
    dock();
    keep();
    told = '';
    hello();
    ask(); // the next stroke is woven like the last choice
  }
  function drop(key) {
    // a shape from the list appears in the middle of the page, ready to be moved
    U.stamp = key;
    U.met = true;
    if (demo) quiet();
    const r = clamp((0.23 * min(W, H)) / V.k, 40, 260),
      c = [(W / 2 - V.x) / V.k, (H / 2 - V.y) / V.k];
    for (
      let g = 0;
      g < 12 &&
      D.o.some(o => {
        const b = boxOf(o);
        return hypot((b[0] + b[2]) / 2 - c[0], (b[1] + b[3]) / 2 - c[1]) < r * 0.2;
      });
      g++
    ) {
      c[0] += r * 0.38;
      c[1] += r * 0.3;
    }
    U.mode = 'area';
    const n = D.o.length;
    put(make('stamp', ST.at(key, c, r), true));
    if (D.o.length > n) choose(D.o[D.o.length - 1]);
  }
  const checked = () => {
    const f = $('fs');
    if (f) f.innerHTML = `<h2>Checked on this drawing</h2>${factList(pic.facts)}`;
    if (Z.ins == 'splines') graph();
  };
  const DO = {
    del: remove,
    close: () => choose(null),
    shutpop() {
      open_ = '';
      pop();
    },
    surprise: () => (Z.ins == 'draw' ? surprise() : DO.invent()),
    examples() {
      gallery(Z.ins);
    },
    unbin() {
      if (binned) {
        shelf.splice(binned.i, 0, binned.e);
        binned = null;
        stash();
        cards();
      }
    },
    all() {
      if (U.tool != 'pick') {
        U.tool = 'pick';
        marks();
      }
      here.draw = 'draw';
      choose(D.o[0] || null, D.o.slice(1));
    },
    wipe() {
      D.o = [];
      D.walls = [];
      done();
      build();
      commit();
      choose(null);
      hello();
    },
    mirrors() {
      mirrors = !mirrors;
      dock();
    },
    nodes() {
      if (!sel || also.length) return;
      nodes = !nodes;
      dot = -1;
      here.draw = 'draw';
      if (nodes && U.tool == 'stamp') U.tool = 'pick';
      done();
      dock();
      ask();
    },
    dup() {
      if (!sel) return;
      const e = max(24, sizeOf(sel)),
        L = chosen().map(o => ({ ...o, id: nid++, ...SH.shift(o, e, e) }));
      D.o.push(...L);
      done();
      build();
      commit();
      choose(L[0], L.slice(1));
    },
    same() {
      if (sel.r) sel.r *= D.cell / sizeOf(sel);
      sel.cell = 0;
      done();
      build();
      commit();
      panel();
      dock();
    },
    front() {
      const L = chosen();
      for (const o of L) if (o.mode != 'hole') o.solo = true;
      D.o = [...D.o.filter(o => !L.includes(o)), ...D.o.filter(o => L.includes(o))];
      done();
      build();
      commit();
      ask();
    },
    back() {
      const L = chosen();
      for (const o of L) if (o.mode != 'hole') o.solo = true;
      D.o = [...D.o.filter(o => L.includes(o)), ...D.o.filter(o => !L.includes(o))];
      done();
      build();
      commit();
      ask();
    },
    corner() {
      sel.pts = sel.pts.map((p, i) => (i == dot ? (p[2] ? [p[0], p[1]] : [p[0], p[1], 1]) : p));
      build();
      commit();
      dock();
    },
    drop() {
      if (sel.mode == 'graph') return;
      const P = SH.drop(sel, dot);
      if (!P) return;
      sel.pts = P;
      dot = -1;
      build();
      commit();
      dock();
    },
    simple() {
      sel.pts = SH.simplify(sel);
      dot = -1;
      build();
      commit();
      dock();
    },
    unwall() {
      D.walls = [];
      build();
      commit();
      panel();
    },
    reset() {
      const l = D;
      go(Z.ins, { ...preset(Z.ins, 0), sec: l.sec, own: l.own });
    },
    more() {
      settle();
      D.mix = [...inks(), fresh()].slice(0, FULL);
      D.one = '';
      rib = D.mix.length - 1;
      mending = 'page';
      redress();
    },
    fewer() {
      settle();
      const t = target();
      if (t.o) {
        t.o.col = '';
        redress(t.o == sel);
        return;
      }
      const was = inks(),
        now = was.filter((_, i) => i != t.i);
      if (!now.length) return;
      const again = Z.ins == 'draw' && D.o.filter(o => o.col === t.c).map(o => (o.col = '')).length > 0;
      if (U.col === t.c) U.col = '';
      D.mix = now;
      D.one = '';
      rib = min(rib, now.length - 1);
      roomy();
      redress(again);
    },
    swap() {
      const [a, b, p] = halves(target().c);
      if (b) dip(PR.make(b, a, p));
    },
    shuffle() {
      settle();
      const was = inks();
      if (was.length < 2) return;
      let now;
      do
        now = was
          .map(c => [Math.random(), c])
          .sort((a, b) => a[0] - b[0])
          .map(q => q[1]);
      while (now.join() == was.join() && new Set(was).size > 1);
      const open = was[rib];
      D.mix = now;
      D.one = '';
      rib = max(0, now.indexOf(open));
      redress();
    },
    photo() {
      $('photo').click();
    },
    stencil() {
      $('stencil').click();
    },
    words() {
      const t = $('words').value.trim();
      if (!t) {
        $('words').focus();
        return;
      }
      const b = sel && boxOf(sel),
        mot = MO.words(t, b ? (b[2] - b[0]) / (b[3] - b[1]) : W < 600 ? 1.5 : 2.6) || letters(t);
      if (mot) weaveIt(mot, true);
      else {
        said = 'That is too long for one panel. Try fewer words.';
        dock();
      }
    },
    dice() {
      D.seed = (D.seed % 99991) + 1;
      done();
      build();
      commit();
      panel();
      picks();
      if (Z.ins == 'grammar') {
        fit();
        if (!calm) play(0);
      }
    },
    unopen() {
      change({ open: {}, openOn: '' });
    },
    obj() {
      $('mesh').click();
    },
    nopts() {
      change({ pts: [] });
    },
    invent() {
      change(INS.ropes.clean(INS.ropes.surprise(D)));
      fit();
      picks();
      if (!calm) play(0);
    },
    draw() {
      const base = Z.at.draw || drawFresh(),
        l = { look: { ...D.look }, ...worn(D) };
      let o,
        w = [],
        cell = 40;
      if (Z.ins == 'grammar') {
        o = [{ mode: 'graph', E: pic.g.object.E, pts: pic.g.object.pts, closed: true }];
        w = pic.g.walls.map(q => ({ x: q.x, y: q.y, s: q.s }));
      } else {
        if (pic.error) return;
        const P = pic.path.map(v => v.p),
          n = clamp(round(P.length / 9), 6, 90),
          pts = Array.from({ length: n }, (_, i) =>
            P[round((i * (P.length - 1)) / (pic.closed ? n : n - 1))].slice(0, 2),
          );
        o = [{ mode: 'line', n: 4, closed: pic.closed, pts }];
        cell = 34;
      }
      go(
        'draw',
        clean({
          ...drawFresh(),
          ...l,
          sec: base.sec,
          cell,
          o: o.map(x => ({ kind: 'lab', pat: 'sq', sym: 1, mir: false, n: 4, ...x })),
          walls: w,
        }),
      );
      setTool('line');
    },
  };
  const spare = new Map(),
    dyed = (d, v) => {
      const [a, b, p] = halves(target().c);
      return d.ink == 'a' ? (b ? PR.make(v, b, p) : v) : PR.make(a, v, p == 'plain' ? 'stripe' : p);
    }; // spare: the second colour a ribbon had before it was plain
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.closest('#book')) return;
    const d = b.dataset;
    if (d.set == 'rub') setTool(JSON.parse(d.v));
    else if (d.set) set(d.set, JSON.parse(d.v));
    else if (d.b) brushTo(d.b);
    else if (d.open) show(d.open);
    else if (d.step) goStep(d.step);
    else if (d.cf) craft.click(d);
    else if (d.group) {
      group_ = d.group;
      dock();
    } else if (d.row) {
      row_ = d.row;
      dock();
    } else if (d.stamp) drop(d.stamp);
    else if (d.new) fresh_(d.new);
    else if (d.doc) openDoc(+d.doc);
    else if (d.bin) binDoc(+d.bin);
    else if (d.fold) {
      const o = sel || U,
        n = parseInt(d.fold);
      if (n == 1) o.mir = /m/.test(d.fold);
      o.sym = n;
      if (sel) {
        build();
        commit();
      }
      keep();
      dock();
      ask();
    } else if (d.tab) {
      tab = d.tab;
      dock();
      pop();
    } else if (d.feast) {
      feast = d.feast;
      dock();
      pop();
    } else if (d.theme) {
      const [f, i] = d.theme.split(':');
      wear(FEASTS.find(q => q.id == f).themes[i]);
    } else if (d.rib) {
      rib = +d.rib;
      mending = 'page';
      dock();
      pop();
    } else if (d.rule) {
      settle();
      const was = inks(),
        now = CO.partners(halves(target().c)[0], d.rule, D.gr),
        again = follow(was, now);
      D.mix = now;
      D.one = '';
      rib = 0;
      mending = 'page';
      roomy();
      redress(again);
    } else if (d.mot) weaveIt(d.mot, d.mot.includes('.') && (sel && sel.pat == 'motif' ? sel.once : true));
    else if (d.own != null) {
      settle();
      const o = mine();
      if (!o) return;
      mending = 'own';
      const c = d.own == 'new' ? fresh() : d.own;
      for (const q of sel ? chosen() : [o]) q.col = c;
      keep();
      redress(o == sel);
    } else if (d.print) {
      const [a, b] = halves(target().c),
        k = a + '|',
        m = b || spare.get(k) || CO.mates(a)[0][1];
      spare.set(k, m);
      dip(PR.make(a, m, d.print));
    } else if (d.mate) {
      const [a, , p] = halves(target().c);
      dip(PR.make(a, d.mate, p == 'plain' ? 'stripe' : p));
    } else if (d.paper != null) set('gp', d.paper && d.paper + '/' + CO.hush(D.gr));
    else if (d.ins) {
      $('explore').close();
      leave();
      go(d.ins);
    } else if (d.ex) {
      const [i, n] = d.ex.split(':');
      if ($('gal').open) $('gal').close();
      sheet = false;
      U.met = true;
      begin(i);
      go(i, i != 'draw' && i == Z.ins ? carry(preset(i, +n)) : preset(i, +n));
    } else if (d.tool) setTool(d.tool);
    else if (d.t != null) play(+d.t);
    else if ('shut' in d) b.closest('dialog').close();
    else if (b.id == 'shut' || b.id == 'tune') {
      if (narrow.matches) sheet = !sheet;
      else U.side = !U.side;
      panel();
      keep();
      restyle();
    } else if (d.do) DO[d.do]();
  });
  for (const I of ['panel', 'pop', 'opts', 'time']) {
    $(I).addEventListener('input', e => {
      const d = e.target.dataset,
        v = +e.target.value;
      if (d.cfn) {
        craft.input(e, true);
        return;
      }
      if (d.num) {
        const o = e.target.nextElementSibling;
        o.textContent = shown(v) + o.dataset.u;
        if (Z.ins != 'draw' || ms < 170 || d.num.startsWith('look')) soon(() => set(d.num, v, true));
      } else if (d.col)
        soon(() => {
          set(d.col, e.target.value, true);
          e.target.parentNode.style.background = e.target.value;
        });
      else if (d.ink)
        soon(() => {
          dip(dyed(d, e.target.value), true);
          e.target.parentNode.style.background = e.target.value;
        });
      else if (d.text) {
        clearTimeout(DO.wait);
        DO.wait = setTimeout(() => {
          set(d.text, e.target.value, true);
          fit();
        }, 260);
      }
    });
    $(I).addEventListener('change', e => {
      const d = e.target.dataset;
      if (d.cfn) {
        craft.input(e, false);
        return;
      }
      if (d.ck == 'every') {
        every = e.target.checked;
        dock();
        return;
      }
      if (d.ck) {
        set(d.ck, e.target.checked);
      } else if (d.num) {
        cancelAnimationFrame(live);
        set(d.num, +e.target.value);
      } else if (d.col) {
        cancelAnimationFrame(live);
        set(d.col, e.target.value);
      } else if (d.ink) {
        cancelAnimationFrame(live);
        dip(dyed(d, e.target.value));
      } else if (d.text) {
        clearTimeout(DO.wait);
        set(d.text, e.target.value);
        fit();
        if (!pic.error && !calm) play(0);
      }
    });
  }
  $('opts').addEventListener('keydown', e => {
    if (e.key == 'Enter' && e.target.id == 'words') {
      if (Z.ins == 'chart') craft.click({ cf: 'words' });
      else DO.words();
    }
  });
  for (const I of ['panel', 'opts'])
    $(I).addEventListener(
      'toggle',
      e => {
        if (e.target.localName == 'details') {
          if ('fold2' in e.target.dataset) U.fold2 = e.target.open;
          else U.fold = e.target.open;
        }
      },
      true,
    );
  $('panel').addEventListener('keydown', e => {
    if (e.key == 'Enter' && e.target.dataset.text) e.target.blur();
  });
  $('undo').onclick = () => step(-1);
  $('redo').onclick = () => step(1);
  $('zin').onclick = () => zoom(1.25);
  $('zout').onclick = () => zoom(0.8);
  $('zfit').onclick = () => {
    if (D.M && Z.ins != 'draw') {
      D.M = null;
      keep();
    }
    fit();
  };
  $('finish').onclick = () => (U.tool == 'flip' ? setTool('line') : endDots(false));
  $('reel').onclick = () => (Z.ins == 'draw' ? filming(true) : play(0));
  $('unfilm').onclick = () => filming(false);
  $('maths').onclick = () => {
    $('kinds').innerHTML = ORDER.filter(i => INS[i])
      .map(i => `<button type="button" data-ins="${i}"><b>${NAME(i)}</b><small>${INS[i].tip}</small></button>`)
      .join('');
    $('explore').showModal();
  };
  $('homeb').onclick = () => home_();
  addEventListener('keydown', e => {
    if (
      e.key == 'Escape' &&
      !$('start').hidden &&
      !document.querySelector('dialog[open]') &&
      holds(...(STEPS[Z.ins] ? [Z.ins, D] : ['draw', { o: [1] }]))
    )
      leave();
  });
  $('play').onclick = () => (playing ? stop() : play());
  $('loop').onclick = () => {
    U.loop = !U.loop;
    bar();
    keep();
    if (U.loop && !playing) play();
  };
  $('scrub').oninput = e => {
    ready();
    playing = false;
    clock = (e.target.value / 1000) * D.sec;
    bar();
    ask();
  };
  $('photo').onchange = async e => {
    // the picture never leaves the page: only its colours are read
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (Z.ins == 'chart') {
      craft.photo(f);
      return;
    }
    try {
      const b = await createImageBitmap(f),
        k = min(1, 150 / max(b.width, b.height)),
        c = document.createElement('canvas');
      c.width = max(1, round(b.width * k));
      c.height = max(1, round(b.height * k));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(b, 0, 0, c.width, c.height);
      wear(CO.of(x.getImageData(0, 0, c.width, c.height).data));
    } catch (x) {
      said = 'That picture could not be read. Try a JPEG or a PNG.';
      dock();
      pop();
    }
  };
  $('stencil').onchange = async e => {
    // again only read here: light and dark become the two threads
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const b = await createImageBitmap(f),
        k = min(1, 56 / max(b.width, b.height)),
        c = document.createElement('canvas');
      c.width = max(2, round(b.width * k));
      c.height = max(2, round(b.height * k));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      x.drawImage(b, 0, 0, c.width, c.height);
      const mot = MO.of(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (!mot) throw 0;
      weaveIt(mot, true);
    } catch (x) {
      said = 'Nothing to weave in that file. A picture with clear light and dark parts works best.';
      dock();
    }
  };
  $('mesh').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 2e6) {
      $('err').hidden = false;
      $('err').textContent = 'That file is larger than 2 MB. Reduce the mesh to about 6,000 faces first.';
      return;
    }
    MESH.text = await f.text();
    MESH.name = f.name;
    const q = INS.weave.clean({ ...D, geo: 'model', model: 'file', fine: 0, M: null });
    change({ ...q, M: null });
    fit();
    if (!pic.error && !calm) play(0);
  };

  /* ---------- examples for Draw ---------- */
  const crc = (r, x = 0, y = 0) =>
      Array.from({ length: 12 }, (_, i) => [
        x + r * cos((i * TAU) / 12 - TAU / 4),
        y + r * sin((i * TAU) / 12 - TAU / 4),
      ]),
    gon = (r, n, q) => ring([0, 0], r, n, -TAU / 4, q),
    rect = (w, h) => [
      [-w, -h, 1],
      [w, -h, 1],
      [w, h, 1],
      [-w, h, 1],
    ],
    par = (n, f, a = 0, b = TAU) => Array.from({ length: n }, (_, i) => f(a + ((b - a) * i) / n));
  const heart = s => [
      [0, -0.5 * s, 1],
      [0.45 * s, -0.9 * s],
      [0.98 * s, -0.5 * s],
      [0.84 * s, 0.1 * s],
      [0.42 * s, 0.6 * s],
      [0, s, 1],
      [-0.42 * s, 0.6 * s],
      [-0.84 * s, 0.1 * s],
      [-0.98 * s, -0.5 * s],
      [-0.45 * s, -0.9 * s],
    ],
    bean = [
      [-250, -60],
      [-120, -210],
      [60, -120],
      [230, -190],
      [250, 40],
      [90, 90],
      [60, 240],
      [-120, 200],
      [-140, 60],
    ],
    ln = (pts, o) => ({ mode: 'line', n: 4, pat: 'sq', closed: false, sym: 1, mir: false, pts, ...o }),
    ar = (pts, o) => ({ mode: 'area', n: 4, pat: 'sq', closed: true, sym: 1, mir: false, pts, ...o });
  const st = (k, x, y, r, pat, o) => ({
      mode: pat[0] == 'n' && +pat[1] ? 'line' : 'area',
      n: +pat[1] || 4,
      pat: +pat[1] ? 'free' : pat,
      closed: true,
      sym: 1,
      mir: false,
      fit: true,
      pts: ST.at(k, [x, y], r),
      ...o,
    }),
    pa = (pat, r, pts, o) => ({
      mode: 'area',
      kind: 'paint',
      n: 4,
      pat,
      r,
      closed: false,
      sym: 1,
      mir: false,
      fit: true,
      pts,
      ...o,
    }),
    cd = (pts, o) => ln(pts, { n: 1, loose: true, ...o }),
    toned = L => L.map((o, i) => ({ tone: i, ...o }));
  const spin = (P, a, x = 0, y = 0) =>
      P.map(p => [x + p[0] * cos(a) - p[1] * sin(a), y + p[0] * sin(a) + p[1] * cos(a), ...(p[2] ? [1] : [])]),
    flip = P => P.map(p => [-p[0], p[1], ...(p[2] ? [1] : [])]),
    dress = (name, more) => {
      const t = THEMES.find(t => t.name == name);
      return { gr: t.gr, mix: t.mix, gp: t.gp, edge: t.edge || '', look: { ...LOOK.Wide }, ...more };
    },
    mo = (k, x, y, r, mot, o) => st(k, x, y, r, 'motif', { mot, ...o }),
    panel_ = (x, y, w, h, mot, o) =>
      ar(
        [
          [x - w, y - h, 1],
          [x + w, y - h, 1],
          [x + w, y + h, 1],
          [x - w, y + h, 1],
        ],
        { pat: 'motif', mot, fit: true, ...o },
      );
  const hook = [
      [0, 330],
      [0, 120],
      [0, -90],
      [-34, -186],
      [-110, -222],
      [-186, -186],
      [-218, -96],
      [-218, -50],
    ],
    jumper = [
      [-92, -262, 1],
      [-40, -236],
      [40, -236],
      [92, -262, 1],
      [172, -226, 1],
      [336, 60, 1],
      [246, 112, 1],
      [180, 0, 1],
      [184, 262, 1],
      [-184, 262, 1],
      [-180, 0, 1],
      [-246, 112, 1],
      [-336, 60, 1],
      [-172, -226, 1],
    ];
  const EX = [
    // the festive ones first
    [
      'Christmas tree',
      [
        st('fir', 0, 40, 300, 'free', { cell: 25, col: '#1f7a4d/#e8c15a/star', tone: 0 }),
        st('star', 0, -276, 66, 'n1', { cell: 34, col: '#e8c15a/#fff3cf/cane' }),
        ...[
          [4, -92, 'star'],
          [-62, 36, 'heart'],
          [74, 58, 'flake'],
          [-92, 186, 'flake'],
          [4, 164, 'diamond'],
          [98, 192, 'star'],
        ].map(([x, y, m], i) =>
          mo('circle', x, y, i ? 34 : 30, m, {
            once: m != 'diamond',
            col: ['#fff3e0/#c8202f/bars', '#ffd36b/#a3152f/dots', '#eaf4fb/#24508a/dots'][i % 3],
          }),
        ),
      ],
      dress('Tinsel'),
    ],
    [
      'Candy canes',
      [
        cd(spin(hook, 0.42, 90, 60), { cell: 112, tone: 0, col: '#fffaf0/#d0142c/stripe' }),
        cd(spin(flip(hook), -0.42, -90, 60), { cell: 112, tone: 0, col: '#fffaf0/#d0142c/stripe' }),
        ln(
          [
            [0, 96],
            [70, 30],
            [168, 60],
            [150, 140],
            [0, 96],
            [-150, 140],
            [-168, 60],
            [-70, 30],
            [0, 96],
          ],
          { n: 2, closed: false, cell: 30, top: true, col: '#2f9e6b/#fffaf0/snow' },
        ),
      ],
      dress('Candy cane'),
    ],
    [
      'Wreath',
      [
        pa('free', 62, crc(205), { closed: true, cell: 27, col: '#1c5b3f/#d9b24c/leaf' }),
        ...[
          [-2.62, 22],
          [-2.44, -20],
          [-1.62, 20],
          [-1.44, -18],
          [-0.62, 24],
          [-0.42, -16],
          [2.7, -4],
        ].map(([a, d]) =>
          st('circle', (205 + d) * cos(a), (205 + d) * sin(a), 12, 'n1', { cell: 38, col: '#b3202c/#f6efe0/dots' }),
        ),
        st('circle', -92, 188, 74, 'hole'),
        st('circle', 92, 188, 74, 'hole'),
        ln(
          [
            [0, 200],
            [84, 128],
            [150, 184],
            [92, 250],
            [0, 200],
            [-92, 250],
            [-150, 184],
            [-84, 128],
            [0, 200],
          ],
          { n: 2, cell: 32, top: true, col: '#b3202c/#f6efe0/dots' },
        ),
        ln(
          [
            [0, 205],
            [40, 268],
            [54, 336],
          ],
          { n: 2, cell: 32, top: true, col: '#b3202c/#f6efe0/dots' },
        ),
        ln(
          [
            [0, 205],
            [-40, 268],
            [-54, 336],
          ],
          { n: 2, cell: 32, top: true, col: '#b3202c/#f6efe0/dots' },
        ),
      ],
      dress('Evergreen'),
    ],
    [
      'Ice crystal',
      toned([
        ln(
          [
            [0, -128],
            [0, -330],
          ],
          { sym: 6, n: 2, cell: 34 },
        ),
        ln(
          [
            [0, -190],
            [58, -250],
          ],
          { sym: 6, mir: true, n: 2, cell: 26 },
        ),
        ln(
          [
            [0, -250],
            [40, -300],
          ],
          { sym: 6, mir: true, n: 1, loose: true, cell: 40 },
        ),
        st('hexagon', 0, 0, 110, 'star6', { cell: 26 }),
      ]),
      dress('Frost'),
    ],
    [
      'Nordic jumper',
      [
        {
          mode: 'area',
          n: 4,
          closed: true,
          sym: 1,
          mir: false,
          fit: true,
          pts: jumper,
          pat: 'motif',
          mot: 'flake',
          cell: 12.5,
          col: '#fbf4e6/#1d2b4a/flake',
        },
        ln(
          [
            [-176, 246],
            [176, 246],
          ],
          { n: 3, cell: 24, top: true, col: '#b3202c/#fbf4e6/flake' },
        ),
        ln(
          [
            [-318, 34],
            [-236, 84],
          ],
          { n: 3, cell: 22, top: true, col: '#b3202c/#fbf4e6/flake' },
        ),
        ln(
          [
            [318, 34],
            [236, 84],
          ],
          { n: 3, cell: 22, top: true, col: '#b3202c/#fbf4e6/flake' },
        ),
      ],
      dress('Frost', { gr: '#dfe9f0', gp: 'flake/#cddce7' }),
    ],
    [
      'Presents',
      [
        mo('gift', -120, 70, 180, 'flake', { col: '#fffaf0/#d0142c/stripe' }),
        mo('gift', 178, 130, 118, 'heart', { col: '#e8c15a/#1f7a4d/dots' }),
        ln(
          [
            [-290, 262],
            [290, 262],
          ],
          { n: 2, cell: 24, col: '#e8c15a/#fff3cf/cane' },
        ),
      ],
      dress('Tinsel'),
    ],
    [
      'Gingerbread heart',
      [
        ar(heart(276), { pat: 'basket', cell: 34, col: '#d0894b/#fff5e6/stitch', fit: true }),
        ln(heart(276), { closed: true, n: 3, cell: 34, col: '#fff5e6/#d5323e/dots', top: true }),
        mo('circle', 0, 10, 112, MO.words('SWEET', 1.6), { once: true, col: '#fff5e6/#d5323e/dots' }),
      ],
      dress('Gingerbread'),
    ],
    [
      'Happy New Year',
      [
        panel_(0, 0, 300, 118, MO.words('Happy New Year', 2.6), { once: true, col: '#e6b84c/#14161f/line' }),
        ln(rect(330, 148), { closed: true, n: 2, cell: 30, col: '#f5ead0/#c58f2a/star' }),
        st('burst', -240, -262, 74, 'star8', { cell: 17, tone: 0 }),
        st('burst', 210, -270, 88, 'star8', { cell: 18, tone: 1 }),
        st('burst', -30, -300, 52, 'star8', { cell: 14, tone: 2 }),
        st('glass', -210, 280, 96, 'free', { cell: 18, tone: 0 }),
        st('glass', 210, 280, 96, 'free', { cell: 18, tone: 1 }),
      ],
      dress('Midnight gold'),
    ],
    [
      'Lanterns',
      [
        cd(
          [
            [-210, -330],
            [-210, -150],
          ],
          { cell: 26, col: '#ffcf5c' },
        ),
        cd(
          [
            [30, -330],
            [30, -60],
          ],
          { cell: 26, col: '#ffcf5c' },
        ),
        cd(
          [
            [240, -330],
            [240, -190],
          ],
          { cell: 26, col: '#ffcf5c' },
        ),
        st('lantern', -210, -40, 118, 'free', { cell: 23, tone: 0 }),
        st('lantern', 30, 90, 150, 'basket', { cell: 30, tone: 0 }),
        st('lantern', 240, -100, 94, 'free', { cell: 20, tone: 1 }),
        mo('circle', 30, 90, 70, 'star', { once: true, col: '#ffcf5c/#b3161b/bars' }),
      ],
      dress('Lantern night'),
    ],
    [
      'Krathong',
      [
        st('krathong', 0, 0, 230, 'free', { cell: 26, tone: 0 }),
        ln(
          [
            [-340, 210],
            [-170, 180],
            [0, 210],
            [170, 180],
            [340, 210],
          ],
          { n: 3, cell: 30, col: '#f3a6c4/#ffffff/dots', top: true },
        ),
        ln(
          [
            [-340, 290],
            [-170, 260],
            [0, 290],
            [170, 260],
            [340, 290],
          ],
          { n: 2, cell: 30, col: '#4c9f5e/#e9e2a0/leaf' },
        ),
        st('moon', 235, -230, 66, 'star8', { cell: 16, col: '#f6c945/#d2541b/flower' }),
      ],
      dress('Moonlit river'),
    ],
    [
      'Butterfly',
      toned([
        st('butterfly', 0, 0, 250, 'free'),
        cd(
          [
            [-4, -84],
            [-16, -190],
            [-58, -286],
            [-96, -276],
            [-82, -244],
          ],
          { tone: 2 },
        ),
        cd(
          [
            [4, -84],
            [16, -190],
            [58, -286],
            [96, -276],
            [82, -244],
          ],
          { tone: 2 },
        ),
      ]),
      { pal: 2 },
    ],
    [
      'Night garden',
      toned([
        st('moon', 235, -205, 74, 'star8', { cell: 18 }),
        ln(
          [
            [-150, 300],
            [-140, 170],
            [-165, 40],
          ],
          { n: 2, top: true, cell: 30 },
        ),
        ln(
          [
            [60, 300],
            [75, 210],
            [40, 120],
          ],
          { n: 2, top: true, cell: 30 },
        ),
        ln(
          [
            [235, 300],
            [222, 200],
            [240, 110],
          ],
          { n: 2, top: true, cell: 30 },
        ),
        st('flower', -165, -60, 130, 'free', { cell: 30 }),
        st('lotus', 40, 60, 105, 'basket', { cell: 26 }),
        st('flower', 240, 60, 88, 'free', { cell: 26 }),
        pa(
          'free',
          34,
          [
            [-330, 318],
            [-160, 300],
            [0, 316],
            [160, 300],
            [330, 318],
          ],
          { cell: 26 },
        ),
        st('butterfly', 20, -200, 74, 'kagome', { cell: 20 }),
      ]),
      { pal: 3, gr: '#17120f' },
    ],
    [
      'Loose ends',
      toned([
        pa('free', 62, [
          [-310, 60],
          [-170, -70],
          [0, 40],
          [160, -60],
          [310, 50],
        ]),
        cd(
          [
            [-330, -70],
            [-230, -120],
            [-150, 40],
            [-210, 130],
            [-270, 40],
            [-150, -80],
            [-20, -110],
            [60, 40],
            [0, 130],
            [-60, 40],
            [50, -80],
            [170, -130],
            [260, 20],
            [200, 110],
            [140, 20],
            [230, -90],
            [330, -110],
          ],
          { col: '#e3b04b' },
        ),
      ]),
      { pal: 9, gr: '#f3dcd8' },
    ],
    [
      'Eight painted petals',
      toned([
        st('hexagon', 0, 0, 92, 'star6', { cell: 24 }),
        st('circle', 0, 0, 132, 'n2', { cell: 32 }),
        pa(
          'free',
          42,
          [
            [0, -205],
            [26, -255],
            [0, -312],
          ],
          { sym: 8, cell: 34 },
        ),
        cd(
          [
            [0, -132],
            [58, -178],
            [100, -262],
            [70, -330],
          ],
          { sym: 8, mir: false },
        ),
      ]),
      { pal: 7, gr: '#1c2350' },
    ],
    [
      'Cat on a mat',
      toned([
        pa(
          'basket',
          70,
          [
            [-280, 190],
            [0, 210],
            [280, 190],
          ],
          { cell: 34 },
        ),
        st('cat', 0, -30, 185, 'free'),
        st('circle', -66, -36, 24, 'n1', { col: '#e8b931', cell: 26 }),
        st('circle', 66, -36, 24, 'n1', { col: '#e8b931', cell: 26 }),
      ]),
      { pal: 11, gr: '#8f1d18' },
    ],
    [
      'Celtic cross',
      [
        ln(crc(150, 0, -70), { closed: true }),
        ln([
          [0, -330],
          [0, 370],
        ]),
        ln([
          [-260, -70],
          [260, -70],
        ]),
      ],
    ],
    ['Eight-point stars', [ar(crc(270), { pat: 'star8' })], { pal: 2, cell: 44 }],
    ['Basket', [ar(heart(280), { pat: 'basket' })], { pal: 3, gr: '#17120f', cell: 46, look: { w: 50, b: 4, g: 2 } }],
    ['Curved heart', [ar(heart(270), { pat: 'hyp', pq: '4,5' })], { pal: 6, look: { ...BROAD } }],
    [
      'Star panel',
      [ln(rect(330, 250), { closed: true, n: 3, cell: 34 }), ar(rect(262, 182), { pat: 'star12', cell: 30 })],
      { pal: 2, gr: '#8f1d18' },
    ],
    [
      'Patchwork',
      [
        ar(rect(300, 220), { pat: 'dia', col: 1 }),
        ar(crc(150, 90), { pat: 'star6', col: 2, cell: 34 }),
        ar(
          [
            [-300, 220, 1],
            [-300, -20, 1],
            [-60, 220, 1],
          ],
          { pat: 'basket', col: 3, cell: 34 },
        ),
      ],
      { pal: 0 },
    ],
    ['Kagome', [ar(gon(290, 6), { pat: 'kagome' })], { pal: 1, cell: 46, look: { ...BROAD } }],
    ['Spiral bean', [ar(bean, { pat: 'spiral', lay: 1 })], { pal: 0, cell: 34, look: { w: 44, b: 0, g: 0 } }],
    ['Plaited spiral', [ar(heart(290), { pat: 'spiral', lay: 2 })], { pal: 1, cell: 22, look: { ...BROAD } }],
    [
      'Maze heart',
      [ar(heart(290), { pat: 'maze', lay: 1, order: 45 })],
      { pal: 0, gr: '#17120f', cell: 23, look: { w: 38, b: 0, g: 0 } },
    ],
    [
      'Hyperbolic star',
      [ar(gon(310, 5, 0.55), { pat: 'hyp', pq: '4,5' })],
      { pal: 3, gr: '#17120f', look: { ...BROAD } },
    ],
    ['Five-pointed star', [ar(gon(300, 5, 0.5), { pat: 'ring' })], { pal: 2 }],
    ['Heart', [ar(heart(260))], { pal: 0, gr: '#8f1d18' }],
    ['Ring of five', [ln(crc(240), { closed: true, n: 5 })], { pal: 0 }],
    [
      'Trefoil',
      [
        ln(
          par(36, t => [112 * (sin(t) + 2 * sin(2 * t)), 112 * (cos(t) - 2 * cos(2 * t))]),
          { closed: true },
        ),
      ],
    ],
    ['Panel with gaps', [ar(rect(300, 220))], { gaps: 100, seed: 3, pal: 2 }],
    [
      'Eight petals',
      [
        ln(
          [
            [0, -70],
            [60, -190],
            [0, -330],
          ],
          { sym: 8, mir: true, n: 2 },
        ),
        ln(crc(200), { closed: true, n: 4 }),
      ],
      { pal: 3, gr: '#17120f' },
    ],
    [
      'Infinity',
      [
        ln(
          par(28, t => [330 * sin(t), 170 * sin(2 * t)]),
          { closed: true, n: 6 },
        ),
      ],
      { pal: 4, gr: '#fbf8f0' },
    ],
    [
      'Frame and boss',
      [
        ln(rect(310, 230), { closed: true }),
        ar(gon(120, 8), { pat: 'ring' }),
        ln(
          [
            [-310, 0],
            [310, 0],
          ],
          { n: 2 },
        ),
        ln(
          [
            [0, -230],
            [0, 230],
          ],
          { n: 2 },
        ),
      ],
      { pal: 2 },
    ],
    [
      'Scroll',
      [
        ln([
          ...par(
            44,
            t => {
              const r = 34 + t * 17;
              return [r * cos(t), r * sin(t)];
            },
            0,
            TAU * 2.4,
          ),
        ]),
      ],
      { pal: 0 },
    ],
    ['One strand', [ar(gon(280, 6), { pat: 'ring' })], { single: true, pal: 0, cell: 46, look: { ...LOOK.Broad } }],
    [
      'Seven points, one line',
      [
        ln(
          par(7, t => [290 * sin(3 * t), -290 * cos(3 * t), 1]),
          { closed: true, n: 1 },
        ),
      ],
      { pal: 0, look: { ...LOOK.Broad } },
    ],
    ['Petal ring', K.ring(4, 12, 300).map(o => ln(o.pts, { closed: true, n: 1 })), { pal: 2, look: { ...LOOK.Broad } }],
  ];
  const FESTIVE = EX.findIndex(e => e[0] == 'Butterfly'),
    example = i => ({
      ...drawFresh(),
      ...(EX[i][2] || {}),
      o: EX[i][1].map(o => ({ ...SH.clean({ ...o, kind: 'ex' }), id: nid++ })),
    });
  for (const i of ORDER) {
    first[i] = total;
    total += i == 'draw' ? EX.length : INS[i].presets.length;
  }
  const TRASH = svg(ACTS[0][2]);
  function gallery(only) {
    // ready-made pieces: those of one studio, or all of them
    const g = (t, L) => `<h3>${t}</h3><div class="g">${L.join('')}</div>`,
      L = i => (i == 'draw' ? EX : INS[i].presets).map((p, n) => thumb(i, n, p[0])),
      d = min(2, devicePixelRatio || 1),
      charts = craft.EX.map(
        ([t], n) =>
          `<button type="button" class="pre" data-ex="chart:${n}"><canvas class="th" data-cx="${n}" width="${72 * d}" height="${72 * d}" aria-hidden="true"></canvas>${t}</button>`,
      );
    $('all').innerHTML =
      (only == 'chart'
        ? ''
        : g('Knot pictures', L('draw').slice(FESTIVE)) + g('Pictures for feasts', L('draw').slice(0, FESTIVE))) +
      (only == 'draw' ? '' : g('Patterns to stitch, knit or weave', charts)) +
      (only
        ? ''
        : ORDER.filter(i => INS[i])
            .map(i => g(NAME(i), L(i)))
            .join(''));
    $('gal').showModal();
    $('all').scrollTop = $('gal').scrollTop = 0;
    for (const c of $('all').querySelectorAll('[data-cx]'))
      craft.portrait(c.getContext('2d'), c.width, c.height, craft.preset(+c.dataset.cx), true);
  }
  $('open').onclick = () => gallery();

  /* ---------- the start page: two ways to begin, and what has been made so far ---------- */
  let shelf = [],
    cur = { draw: 0, chart: 0 },
    binned = null,
    arts = 0;
  const holds = (i, d) => (i == 'draw' ? d.o.length : d.it.length),
    bars = () => [$('top'), document.querySelector('main')]; // shelf: {id, ins, t, d, pic}; cur: which of them is open in each studio
  let shelfPending = false;
  const stash = () => {
    try {
      localStorage.setItem('knot3', JSON.stringify({ shelf, cur }));
      shelfPending = false;
    } catch (e) {
      shelfPending = true;
    }
    $('storageWarning').hidden = !shelfPending;
    return !shelfPending;
  };
  const portrait = () => {
    const w = 296,
      h = 200,
      c = canvas(w, h),
      x = c.getContext('2d');
    if (Z.ins == 'chart') craft.portrait(x, w, h, D);
    else {
      const b = box(),
        k = min((w - 30) / (b[2] - b[0]), (h - 26) / (b[3] - b[1]), 2);
      scene(x, canvas(1, 1), w, h, k, w / 2 - ((b[0] + b[2]) / 2) * k, h / 2 - ((b[1] + b[3]) / 2) * k, TL.at(D.sec), {
        bg: D.gr,
      });
    }
    return c.toDataURL('image/jpeg', 0.82);
  };
  const borrow = (i, d, f) => {
    settle();
    const w = [Z.ins, D, clock];
    Z.ins = i;
    D = d;
    clock = d.sec;
    build();
    try {
      return f();
    } finally {
      [Z.ins, D, clock] = w;
      build();
    }
  }; // look at another piece of work for a moment
  function tuck() {
    // the open piece goes on the shelf as it is now; an emptied page leaves there what it was before
    const i = Z.ins;
    if (!STEPS[i] || (window.Library && Library.busy)) return;
    settle();
    if (!holds(i, D)) {
      if (cur[i]) {
        cur[i] = 0;
        stash();
      }
      return;
    }
    const d = JSON.stringify(D);
    let e = shelf.find(q => q.id == cur[i]);
    if (e && JSON.stringify(e.d) == d) {
      if (shelfPending) stash();
      return;
    }
    if (!e) {
      e = { id: 1 + max(0, ...shelf.map(q => q.id)), ins: i };
      cur[i] = e.id;
    }
    Object.assign(e, { d: JSON.parse(d), t: Date.now(), pic: portrait() });
    shelf = [e, ...shelf.filter(q => q != e)];
    stash();
  }
  const when = t => {
      const d = new Date(t);
      return d.toDateString() == new Date().toDateString()
        ? 'Today ' + d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
        : d.toLocaleDateString('en', { day: 'numeric', month: 'short' });
    },
    kindOf = e =>
      e.ins == 'lab'
        ? e.n || 'Pattern'
        : e.ins == 'draw'
          ? 'Knot picture'
          : (Chart.CRAFTS[e.d && e.d.craft] || Chart.CRAFTS.cross).name;
  function cards() {
    $('shelf').hidden = !shelf.length;
    $('towork').hidden = !shelf.length;
    $('towork').textContent = `Your work (${shelf.length})`;
    $('shelf').querySelector('.run1').innerHTML = shelf
      .map(
        e =>
          `<div class="kept"><button type="button" data-doc="${e.id}">${e.pic ? `<img src="${e.pic}" alt="">` : '<i class="no"></i>'}<span>${kindOf(e)}<small>${when(e.t)}</small></span></button><button type="button" class="sq bin" data-bin="${e.id}" aria-label="Delete this ${kindOf(e).toLowerCase()}" title="Delete">${TRASH}</button></div>`,
      )
      .join('');
    $('undone').innerHTML = binned
      ? '<span>Deleted.</span><button type="button" data-do="unbin">Bring back</button>'
      : '';
  }
  function home_(first) {
    if (act) cancel();
    if (film) filming(false);
    playing = false;
    if (demo) quiet();
    if (open_) {
      open_ = '';
      pop();
    }
    tuck();
    cards();
    $('start').hidden = false;
    for (const e of bars()) e.inert = true;
    $('start').scrollTop = 0;
    if (!first) ($('wall').querySelector('button') || $('open')).focus({ preventScroll: true });
  }
  $('towork').onclick = () => $('undoing').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  function leave() {
    if ($('start').hidden) return;
    $('start').hidden = true;
    for (const e of bars()) e.inert = false;
    arts++;
    binned = null;
  }
  function fresh_(i) {
    // an empty page, dressed for the season; or an empty grid
    leave();
    here[i] = STEPS[i][0][0];
    mirrors = false;
    if (i == 'chart') {
      go('chart', craft.fresh(), { play: false });
      return;
    }
    Object.assign(U, { tool: 'draw', mode: 'line', sym: 1, mir: false });
    const t = SEASON && SEASON.themes[0],
      f = drawFresh();
    go(
      'draw',
      t
        ? {
            ...f,
            gr: t.gr,
            mix: t.mix.slice(),
            gp: t.gp || '',
            edge: t.edge || '',
            look: { ...(t.mix.some(PR.of) ? LOOK.Wide : LOOK.Ribbon) },
          }
        : { ...f, pal: 2 },
      { play: false },
    );
  }
  function openDoc(id) {
    const e = shelf.find(q => q.id == id);
    if (!e) return;
    if (e.ins == 'lab') {
      if (!Library.open(e.d, id, true)) $('oops').textContent = 'That piece could not be opened.';
      return;
    }
    leave();
    U.tool = 'pick';
    here = { draw: 'draw', chart: 'design' };
    go(e.ins, cleanAt(e.ins, e.d), { play: false, id });
  }
  function binDoc(id) {
    const i = shelf.findIndex(q => q.id == id);
    if (i < 0) return;
    const e = shelf[i];
    binned = { e, i };
    shelf.splice(i, 1);
    if (cur[e.ins] == id) {
      cur[e.ins] = 0;
      const f = e.ins == 'draw' ? drawFresh() : craft.fresh();
      Z.at[e.ins] = f;
      if (Z.ins == e.ins) {
        D = f;
        hist = [];
        hi = -1;
        clock = D.sec;
        build();
        commit();
      }
    }
    stash();
    keep();
    cards();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && $('start').hidden) tuck();
  });
  /* ---------- from a picture to something for the hand ---------- */
  let lent_ = null;
  function flatKnot() {
    if (lent_) return lent_; // the last knot picture in plain colours, so that squares can show it
    const d = Z.ins == 'draw' ? D : Z.at.draw;
    if (!d || !d.o.length) return null;
    const plain = c => (typeof c == 'string' && c ? tint(c) : c),
      q = {
        ...d,
        gp: '',
        one: plain(d.one),
        mix: d.mix ? d.mix.map(tint) : null,
        look: { ...d.look, w: max(30, min(38, d.look.w)), b: max(7, d.look.b), g: 0 },
        o: d.o.map(o => ({ ...o, col: plain(o.col) })),
      };
    return borrow('draw', q, () => {
      const r = X.ratio;
      X.ratio = 0;
      try {
        const g = shot(900),
          c = canvas(g.w, g.h),
          b = box(),
          cell = min(...pic.parts.map(p => p.cell), pic.cell || 40);
        scene(c.getContext('2d'), canvas(1, 1), g.w, g.h, g.k, g.x, g.y, TL.at(D.sec), { bg: D.gr, fine: true });
        return {
          c,
          across: ((b[2] - b[0]) / ((cell * D.look.w) / 100)) * 3,
          pal: [...new Set([D.gr, ...inks().map(tint), ...D.o.map(o => o.col).filter(c => /^#/.test(c)), style().ink])],
        };
      } finally {
        X.ratio = r;
      }
    });
  }
  let cord = 5;
  function byHand() {
    // what the save window offers for a knot picture
    const H = $('hand');
    if (Z.ins != 'draw' || !pic.count[0]) {
      H.innerHTML = '';
      return;
    }
    const C = Cord.tell(pic, plan, cord),
      m = v => (v / 1000).toFixed(1);
    H.innerHTML = `<h3>Make it by hand</h3><div class="hands"><button type="button" data-hand="chart"><b>Stitch chart of it</b><small>For cross-stitch, knitting, crochet or weaving. It opens as a new pattern</small></button><button type="button" data-hand="cord"${C.ok ? '' : ' disabled'}><b>Cord pattern (PDF)</b><small>${C.ok ? `True size, ${Chart.cm(C.size[0] / 10)} by ${Chart.cm(C.size[1] / 10)} cm, with the length of each of ${C.list.length} cord${C.list.length > 1 ? 's' : ''}` : C.why}</small></button></div>${C.ok || /thinner/.test(C.why) ? `<div class="mm"><span>Width of the cord</span><div class="seg">${[3, 5, 8, 12].map(v => `<button type="button" data-mm="${v}" aria-pressed="${v == cord}">${v} mm</button>`).join('')}</div></div>` : ''}`;
  }
  async function handOver(k) {
    if (k == 'chart') {
      $('exp').close();
      here.chart = 'design';
      go('chart', craft.fresh(), { play: false });
      craft.click({ cf: 'knot' });
      return;
    }
    const R = $('res'),
      me = ++job;
    R.textContent = 'Making the file';
    await breathe();
    try {
      const m = await save('cord-pattern.pdf', new Blob([Cord.pdf(pic, plan, cord)], { type: 'application/pdf' }));
      if (me == job) R.textContent = m;
    } catch (e) {
      console.error(e);
      R.textContent = 'That file could not be made. Try a thinner cord.';
    }
    R.scrollIntoView({ block: 'nearest' });
  }

  const begin = i => {
    leave();
    if (STEPS[i]) {
      here[i] = i == 'chart' ? 'design' : 'draw';
      if (i == 'draw') U.tool = 'pick';
    }
  }; // something that is already there is opened to be looked at and changed
  /* ---------- open a file: a saved drawing, or the shapes in an SVG ---------- */
  $('pickfile').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const t = await f.text();
    try {
      if (/^\s*\{/.test(t)) {
        const j = JSON.parse(t);
        if (j.lib) {
          if (!Library.open(j.lib, 0, true)) throw 0;
          return;
        }
        const z = cleanAll({ ...(j.doc || {}), mesh: j.mesh });
        const one = z.at[z.ins];
        if (!one || (z.ins == 'draw' && !one.o.length && !(j.doc && j.doc.at && j.doc.at.draw))) throw 0;
        pack();
        const i = z.ins;
        delete z.at[i];
        Z.at = { ...Z.at, ...z.at };
        begin(i);
        go(i, one, { play: false });
      } else {
        const o = fromSVG(t);
        if (!o.length) throw 0;
        begin('draw');
        go('draw', { ...drawFresh(), o });
      }
    } catch (x) {
      $('oops').textContent = 'Nothing to draw in that file. Try an SVG or a saved drawing.';
      setTimeout(() => ($('oops').textContent = ''), 5000);
    }
  };
  function fromSVG(text) {
    // only geometry attributes are copied into a scratch SVG; nothing from the file is run
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'),
      NS = 'http://www.w3.org/2000/svg',
      s = document.createElementNS(NS, 'svg'),
      out = [];
    s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    document.body.append(s);
    const at_ = {
      path: ['d'],
      circle: ['cx', 'cy', 'r'],
      ellipse: ['cx', 'cy', 'rx', 'ry'],
      rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
      line: ['x1', 'y1', 'x2', 'y2'],
      polyline: ['points'],
      polygon: ['points'],
    };
    for (const e of [...doc.querySelectorAll(Object.keys(at_).join())].slice(0, 120)) {
      if (e.closest('defs,clipPath,mask,symbol,pattern,marker')) continue;
      const n = document.createElementNS(NS, e.localName);
      for (const a of at_[e.localName]) if (e.hasAttribute(a)) n.setAttribute(a, e.getAttribute(a));
      let top = n;
      for (let p = e; p && p.nodeType == 1; p = p.parentNode)
        if (p.hasAttribute('transform')) {
          const g = document.createElementNS(NS, 'g');
          g.setAttribute('transform', p.getAttribute('transform'));
          g.append(top);
          top = g;
        }
      s.append(top);
      let L = 0;
      try {
        L = n.getTotalLength();
      } catch (x) {
        /* empty path */
      }
      if (!L) continue;
      const M = n.getCTM(),
        m = clamp(round(L / 2), 60, 1500),
        runs = [[]];
      let q = null;
      for (let i = 0; i <= m; i++) {
        const z = n.getPointAtLength((L * i) / m),
          p = [M.a * z.x + M.c * z.y + M.e, M.b * z.x + M.d * z.y + M.f],
          u = [z.x, z.y];
        if (q && hypot(u[0] - q[0], u[1] - q[1]) > (L / m) * 1.8 + 1e-6) runs.push([]);
        runs[runs.length - 1].push(p);
        q = u;
      }
      const fill = (
        e.getAttribute('fill') ||
        (e.getAttribute('style') || '').match(/fill:\s*([^;]+)/)?.[1] ||
        (
          e.closest('[fill]') || {
            getAttribute() {
              return 'black';
            },
          }
        ).getAttribute('fill')
      ).trim();
      for (const r of runs) if (r.length > 3) out.push({ r, area: fill != 'none' && e.localName != 'line' });
    }
    s.remove();
    if (!out.length) return [];
    const A = out.flatMap(o => o.r),
      x0 = min(...A.map(p => p[0])),
      x1 = max(...A.map(p => p[0])),
      y0 = min(...A.map(p => p[1])),
      y1 = max(...A.map(p => p[1])),
      k = 640 / (max(x1 - x0, y1 - y0) || 1);
    return out
      .slice(0, 80)
      .map(o => {
        const f = K.fit(o.r.map(p => [(p[0] - (x0 + x1) / 2) * k, (p[1] - (y0 + y1) / 2) * k]));
        return {
          lay: 1,
          order: 40,
          pq: '4,5',
          ...(o.area && f.closed ? ar(f.pts) : ln(f.pts, { closed: f.closed })),
          id: nid++,
          kind: 'svg',
        };
      })
      .filter(o => o.pts.length > 1);
  }

  /* ---------- export ---------- */
  const X = { ratio: 0, px: 1080 },
    RAT = [
      ['Fit', 0],
      ['1:1', 1],
      ['9:16', 9 / 16],
      ['16:9', 16 / 9],
    ],
    FILES = [
      ['mp4', 'MP4 or WebM video', 'The whole animation, ready to post'],
      ['gif', 'GIF', 'The animation as a looping picture, up to 720 pixels'],
      ['png', 'PNG', 'A still picture, transparent if you like'],
      ['svg', 'SVG', 'Vectors to edit in Illustrator, Figma or Inkscape'],
      ['anim', 'Animated SVG', 'Vectors that draw themselves in a browser'],
      ['json', 'Drawing file', 'Open it here again and go on'],
    ].sort((a, b) => (a[0] == 'png' ? -1 : 0) - (b[0] == 'png' ? -1 : 0));
  const opts = () => {
    $('ratio').innerHTML = RAT.map(
      ([t], i) => `<button type="button" data-ratio="${i}" aria-pressed="${X.ratio == i}">${t}</button>`,
    ).join('');
    $('px').innerHTML = [720, 1080, 2160]
      .map(p => `<button type="button" data-px="${p}" aria-pressed="${X.px == p}">${p}</button>`)
      .join('');
  };
  opts();
  $('files').innerHTML = FILES.map(
    f => `<button type="button" data-file="${f[0]}"><b>${f[1]}</b><small>${f[2]}</small></button>`,
  ).join('');
  let job = 0,
    saver = null,
    saverKnown = !(window.claude && window.claude.use);
  const saving = saverKnown
    ? Promise.resolve(null)
    : window.claude.use('downloads').then(
        d => {
          saver = d;
          saverKnown = true;
          return d;
        },
        () => {
          saverKnown = true;
          return null;
        },
      );
  const drawsItself = () => plan && plan.strands.length && !pic.layers.length;
  $('out').onclick = () => {
    if (Z.ins == 'chart') {
      if (here.chart != 'make') goStep('make');
      return;
    }
    if (act) cancel();
    settle();
    if (demo) quiet();
    playing = false;
    clock = D.sec;
    bar();
    ask();
    ready();
    $('res').textContent = '';
    const no = pic.error || !pic.count[0];
    $('files')
      .querySelectorAll('button')
      .forEach(b => {
        b.disabled = no || (b.dataset.file == 'anim' && !drawsItself());
        if (b.dataset.file == 'anim')
          b.querySelector('small').textContent =
            drawsItself() || no
              ? FILES.find(f => f[0] == 'anim')[2]
              : 'Only for flat ribbons of one width. Use MP4 or GIF here';
      });
    if (no) $('res').textContent = 'There is nothing to save yet. Draw something first.';
    byHand();
    $('exp').showModal();
  };
  $('exp').addEventListener('close', () => job++);
  $('exp').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.ratio) {
      X.ratio = +d.ratio;
      opts();
    } else if (d.px) {
      X.px = +d.px;
      opts();
    } else if (d.file) run(d.file);
    else if (d.mm) {
      cord = +d.mm;
      byHand();
    } else if (d.hand) handOver(d.hand);
  });
  function shot(long) {
    const b = box(),
      p = pic.kind == 'disc' || pic.kind == 'space' ? 24 : pic.cell * 0.9;
    let w = b[2] - b[0] + 2 * p,
      h = b[3] - b[1] + 2 * p;
    const r = RAT[X.ratio][1];
    if (r) {
      if (w / h < r) w = h * r;
      else h = w / r;
    }
    const k = long / max(w, h),
      even = v => max(2, 2 * round((v * k) / 2)),
      Wp = even(w),
      Hp = even(h),
      c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    return {
      w: Wp,
      h: Hp,
      k,
      x: Wp / 2 - c[0] * k,
      y: Hp / 2 - c[1] * k,
      box: [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2],
    };
  }
  const vector = clear => papered(vector_(clear), shot(1000).box, clear ? null : D.gr); // the still picture as SVG
  function vector_(clear) {
    const B = shot(1000).box,
      bg = clear ? null : D.gr,
      n = v => round(v * 10) / 10,
      head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[B[0], B[1], B[2] - B[0], B[3] - B[1]].map(n).join(' ')}" width="${round(B[2] - B[0])}" height="${round(B[3] - B[1])}">${bg ? `<rect x="${n(B[0])}" y="${n(B[1])}" width="${n(B[2] - B[0])}" height="${n(B[3] - B[1])}" fill="${bg}"/>` : ''}`;
    if (pic.kind == 'disc')
      return (
        head +
        (pic.rim
          ? `<circle r="${RD}" fill="none" stroke="${light() ? '#14242b' : tint(inks()[0])}" stroke-opacity=".55" stroke-width="1.4"/>`
          : '') +
        P3.svgBands(bandsAt(eye(), 1.5, 2), bg) +
        '</svg>'
      );
    if (pic.kind == 'space')
      return head + P3.svgSpace(P3.view(pic.sp, eye(), style(), RS, null, { bg: D.gr }), bg) + '</svg>';
    const under = pic.layers.length
        ? pic.bent
            .map((g, k) =>
              (g.hide || []).reduce(
                (s, h, i) =>
                  `<clipPath id="b${k}h${i}"><path clip-rule="evenodd" d="${K.shade(h)}"/></clipPath><g clip-path="url(#b${k}h${i})">${s}</g>`,
                P3.svgBands(
                  P3.bands(P3.sparse(paintable(g.g || g), g.unit, 1.5, 2), styled(style(), g.by), g.unit),
                  bg,
                ),
              ),
            )
            .join('')
        : '',
      dark_ = under && K.cast(plan),
      low = dark_
        ? `<mask id="below" maskUnits="userSpaceOnUse" x="${B[0]}" y="${B[1]}" width="${B[2] - B[0]}" height="${B[3] - B[1]}"><rect x="${B[0]}" y="${B[1]}" width="${B[2] - B[0]}" height="${B[3] - B[1]}" fill="#fff"/>${dark_}</mask><g mask="url(#below)">${under}</g>`
        : under;
    let s = plan.strands.length ? K.svg(plan, { box: B, bg, under: low }) : head + low + '</svg>';
    if (pic.kind == 'spline' && D.comb) {
      const C = comb(pic);
      s = s.replace(
        '</svg>',
        `<g fill="none" stroke="${hot()}"><path stroke-width="1.1" stroke-opacity=".5" d="${C.filter(
          (_, i) => i % 2 == 0,
        )
          .map(c => `M${n(c[0])} ${n(c[1])}L${n(c[2])} ${n(c[3])}`)
          .join(
            '',
          )}"/><path stroke-width="2" stroke-linejoin="round" d="M${C.map(c => n(c[2]) + ' ' + n(c[3])).join('L')}${pic.closed ? 'Z' : ''}"/></g></svg>`,
      );
    }
    return s;
  }
  const canvas = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    breathe = () => new Promise(r => setTimeout(r, 0)),
    size = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : max(1, round(n / 1e3)) + ' KB');
  async function save(name, blob) {
    if (!saverKnown) await Promise.race([saving, new Promise(r => setTimeout(r, 6000))]);
    if (window.claude && window.claude.use) {
      if (!saver) return 'This view cannot save files. Open the page full screen in a browser and try again.';
      try {
        await saver.save({ filename: name, data: blob });
        return 'Saved ' + name;
      } catch (e) {
        const c = e && e.code;
        return c == 'declined'
          ? 'Not saved yet. Press “Save again” when you are ready.'
          : c == 'rate_limited'
            ? 'Wait a moment, then press “Save again”.'
            : c == 'too_large'
              ? 'The file is too large. Choose a smaller size or a shorter animation.'
              : 'This view cannot save files. Open the page full screen in a browser and try again.';
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e4);
    return 'Saved ' + name;
  }
  const asFile = () =>
    new Blob(
      [
        JSON.stringify({
          app: 'kaleidozoo',
          v: 2,
          doc: { ins: Z.ins, at: { [Z.ins]: D } },
          ...(Z.ins == 'weave' && D.model == 'file' && D.geo == 'model' ? { mesh: MESH } : {}),
        }),
      ],
      { type: 'application/json' },
    );
  async function run(kind) {
    const me = ++job,
      R = $('res'),
      clear = $('clearbg').checked,
      stale = () => me != job;
    R.innerHTML = '<p></p><progress max="1" value="0"></progress>';
    const see = () => R.scrollIntoView({ block: 'nearest' }),
      say = R.firstChild,
      bar_ = R.lastChild,
      prog = (i, n, t) => {
        bar_.value = i / n;
        say.textContent = `${t} ${round((i / n) * 100)}%`;
      };
    say.textContent = 'Preparing the file';
    see();
    await breathe();
    ready();
    try {
      let blob,
        ext = kind == 'anim' ? 'svg' : kind,
        name =
          { draw: 'knot', weave: 'weave', ropes: 'rope', knots: 'knot', splines: 'curve', grammar: 'panel' }[Z.ins] +
          (kind == 'anim' ? '-animated' : ''),
        g,
        st = TL.at(D.sec);
      if (kind == 'json') blob = asFile();
      else if (kind == 'svg') blob = new Blob([vector(clear)], { type: 'image/svg+xml' });
      else if (kind == 'anim')
        blob = new Blob(
          [
            papered(
              K.svgAnimated(plan, {
                box: shot(1000).box,
                bg: clear ? null : D.gr,
                seconds: D.sec,
                steps: TL.has('graph'),
                together: D.tog,
                guide: hot(),
                pencil: light() ? '#14242b' : '#f3e7c9',
                shapes: (knot.lines || []).map(l => ({ pts: l.P, closed: false })),
              }),
              shot(1000).box,
              clear ? null : D.gr,
            ),
          ],
          { type: 'image/svg+xml' },
        );
      else if (kind == 'png') {
        g = shot(X.px);
        const c = canvas(g.w, g.h);
        scene(c.getContext('2d'), canvas(1, 1), g.w, g.h, g.k, g.x, g.y, st, { bg: clear ? null : D.gr, fine: true });
        blob = await new Promise(r => c.toBlob(r, 'image/png'));
      } else {
        const loops = /turn|morph|sweep/.test(TL.S[TL.S.length - 1].name),
          T = D.sec + (loops ? 0.2 : 1.4),
          gif = kind == 'gif';
        g = shot(gif ? min(720, X.px) : X.px);
        const c = canvas(g.w, g.h),
          lay = canvas(g.w, g.h),
          q = c.getContext('2d', { willReadFrequently: gif }),
          draw = t => scene(q, lay, g.w, g.h, g.k, g.x, g.y, TL.at(min(t, D.sec)), { bg: D.gr, fine: true });
        if (gif) {
          const cs = max(4, Math.ceil((T * 100) / 300)),
            n = round((T * 100) / cs),
            G = K.gif(g.w, g.h, cs);
          for (let i = 0; i < n; i++) {
            if (stale()) return;
            draw((i * cs) / 100);
            G.add(q.getImageData(0, 0, g.w, g.h).data, i == n - 1 ? 60 : cs);
            if (i % 3 == 0) {
              prog(i, n, 'Drawing frames');
              await breathe();
            }
          }
          say.textContent = 'Compressing the GIF';
          await breathe();
          blob = new Blob([G.end()], { type: 'image/gif' });
        } else {
          const v = await video(c, draw, T, g, prog, stale);
          if (!v) return;
          blob = v.blob;
          ext = v.ext;
        }
      }
      if (stale()) return;
      const file = `${name}.${ext}`,
        url = URL.createObjectURL(blob);
      R.innerHTML = '';
      hello();
      const el = document.createElement(/mp4|webm/.test(ext) ? 'video' : 'img');
      if (ext != 'json') {
        if (el.localName == 'video') {
          el.controls = el.loop = el.muted = el.autoplay = el.playsInline = true;
        } else el.alt = 'Preview of the exported file';
        el.onload = el.onloadeddata = see;
        el.src = url;
        R.append(el);
      }
      const p = document.createElement('p'),
        b = document.createElement('button');
      b.type = 'button';
      b.className = 'main';
      b.textContent = 'Save again';
      b.style.justifySelf = 'start';
      b.onclick = async () => (p.textContent = await save(file, blob));
      R.append(p, b);
      p.textContent = `${file}, ${size(blob.size)}`;
      see();
      const m = await save(file, blob);
      if (!stale()) p.textContent = `${m} (${size(blob.size)})`;
    } catch (e) {
      console.error(e);
      if (!stale()) R.textContent = 'That file could not be made. Choose a smaller size or another format.';
    }
  }
  async function video(c, draw, T, g, prog, stale) {
    // every frame is computed, so the film is smooth however slow the machine is
    const fps = 30,
      n = round(T * fps);
    if (window.VideoEncoder) {
      let cfg = null;
      for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.42001f']) {
        const t = { codec, width: g.w, height: g.h, bitrate: clamp(g.w * g.h * 5, 2e6, 2e7), framerate: fps };
        try {
          if ((await VideoEncoder.isConfigSupported(t)).supported) {
            cfg = t;
            break;
          }
        } catch (e) {
          /* next */
        }
      }
      if (cfg) {
        if (!window.Mp4Muxer)
          await new Promise((ok, no) => {
            const s = document.createElement('script');
            s.src = 'mp4-muxer.js';
            s.onload = ok;
            s.onerror = no;
            document.head.append(s);
          });
        const M = new Mp4Muxer.Muxer({
          target: new Mp4Muxer.ArrayBufferTarget(),
          video: { codec: 'avc', width: g.w, height: g.h, frameRate: fps },
          fastStart: 'in-memory',
        });
        let bad = null;
        const E = new VideoEncoder({ output: (a, b) => M.addVideoChunk(a, b), error: e => (bad = e) });
        try {
          E.configure(cfg);
          for (let i = 0; i < n; i++) {
            if (stale()) return null;
            if (bad) throw bad;
            draw(i / fps);
            const f = new VideoFrame(c, { timestamp: round((i * 1e6) / fps), duration: round(1e6 / fps) });
            try {
              E.encode(f, { keyFrame: i % 60 == 0 });
            } finally {
              f.close();
            }
            while (E.encodeQueueSize > 8) {
              if (stale()) return null;
              if (bad) throw bad;
              await new Promise(r => setTimeout(r, 4));
            }
            if (i % 4 == 0) {
              prog(i, n, 'Making the video');
              await breathe();
            }
          }
          await E.flush();
          if (stale()) return null;
          M.finalize();
          return { blob: new Blob([M.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
        } finally {
          if (E.state !== 'closed') E.close();
        }
      }
    }
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(
      t => window.MediaRecorder && MediaRecorder.isTypeSupported(t),
    );
    if (!type) throw Error('no encoder');
    if (stale()) return null;
    draw(0);
    const stream = c.captureStream(fps),
      parts = [];
    let rec, bad;
    try {
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
      rec.ondataavailable = e => parts.push(e.data);
      rec.onerror = e => (bad = e.error || Error('recording failed'));
      const end = new Promise(r => (rec.onstop = r));
      rec.start();
      const t0 = performance.now();
      for (;;) {
        const t = (performance.now() - t0) / 1000;
        if (stale()) return null;
        if (bad) throw bad;
        draw(t);
        prog(min(t, T), T, 'Recording the video');
        if (t >= T) break;
        await new Promise(requestAnimationFrame);
      }
      rec.stop();
      await end;
      if (bad) throw bad;
      if (stale()) return null;
      return { blob: new Blob(parts, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' };
    } finally {
      if (rec?.state === 'recording') rec.stop();
      for (const track of stream.getTracks()) track.stop();
    }
  }

  /* ---------- the craft studio is lent the page ---------- */
  const craft = Craft({
    get D() {
      return D;
    },
    get V() {
      return V;
    },
    get W() {
      return W;
    },
    get H() {
      return H;
    },
    get fat() {
      return fat;
    },
    get step() {
      return here.chart;
    },
    get feast() {
      return feast;
    },
    cv,
    cx,
    esc,
    svg,
    SEASON,
    FEASTS,
    letters,
    knot: flatKnot,
    file: () => $('photo').click(),
    json: asFile,
    save,
    goStep,
    fit,
    ask,
    commit,
    dock,
    badges,
    see: v => [...$('see').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v == v)),
  });

  /* ---------- start ---------- */
  new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(),
      d = devicePixelRatio || 1,
      first_ = !W;
    if (!r.width) return;
    const ox = (r.width - W) / 2,
      oy = (r.height - H) / 2;
    W = r.width;
    H = r.height;
    cv.width = round(W * d);
    cv.height = round(H * d);
    if (first_ || (Z.ins == 'chart' && snugly())) fit();
    else {
      V.x += ox;
      V.y += oy;
    }
    ask();
  }).observe(cv);
  const start = d => {
    // a page that was open when it was updated stays where it was; every other visit begins on the start page
    let s = d && d.Z ? d : null,
      back = !!s && s.v > 2 && !s.home;
    const readLocal = key => {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch (e) {
        return null;
      }
    };
    if (!s) {
      s = readLocal('knot2');
      if (!s?.Z) {
        const old = readLocal('knot1');
        s = old?.D?.o?.length ? { Z: old.D, U: old.U } : null;
      }
    }
    if (s && s.U) for (const k in U) if (typeof s.U[k] == typeof U[k]) U[k] = s.U[k];
    if (!/^(draw|stamp|erase)$/.test(U.tool)) U.tool = 'draw';
    if (!PATS.some(p => p[0] == U.pat)) U.pat = 'free';
    if (!ST.LIST.some(l => l[0] == U.stamp)) U.stamp = 'heart';
    if (!MO.valid(U.mot)) U.mot = 'flake';
    if (PR.valid(U.col) == false) U.col = '';
    if (s && !(s.U && 'met' in s.U))
      Object.assign(U, { met: true, sym: 1, mir: false, mode: 'line', n: 4, cell: 0, col: '' });
    if (!/^(line|area|hole)$/.test(U.mode)) U.mode = 'line';
    U.n = clamp(U.n | 0, 1, 10);
    U.wide = clamp(+U.wide || 1.7, 0.8, 4.5);
    if (!PQ.includes(U.pq)) U.pq = '4,5';
    U.sym = clamp(U.sym | 0, 1, 12);
    U.lay = clamp(U.lay | 0, 1, 4);
    const z = s && s.Z ? cleanAll({ ...s.Z, mesh: s.mesh }) : { ins: 'draw', at: {} };
    Z = z;
    if (!Z.at[Z.ins]) Z.at[Z.ins] = Z.ins == 'draw' ? { ...drawFresh(), pal: 2 } : preset(Z.ins, 0);
    D = Z.at[Z.ins];
    clock = D.sec;
    try {
      const k = readLocal('knot3');
      if (k && Array.isArray(k.shelf)) {
        shelf = k.shelf
          .filter(e => e && (STEPS[e.ins] || e.ins == 'lab') && e.d && typeof e.d == 'object')
          .map((e, i) => ({
            id: num(e.id, 1, 1e9, i + 1) | 0,
            ins: e.ins,
            t: num(e.t, 0, 1e14, 0),
            d: e.d,
            ...(e.ins == 'lab' ? { n: String(e.n || 'Pattern').slice(0, 40) } : {}),
            pic: /^data:image\/(jpeg|png);base64,[\w+/=]+$/.test(e.pic) ? e.pic : '',
          }));
        for (const i in cur) {
          const saved = shelf.find(e => e.id == k.cur?.[i] && e.ins == i);
          // Recovery and the shelf are written separately. A mismatched snapshot
          // must get a new slot instead of overwriting the saved drawing at startup.
          const recovered = s?.Z?.at?.[i] || (i == 'draw' && s?.Z?.o ? s.Z : null);
          cur[i] = saved && (!recovered || JSON.stringify(saved.d) == JSON.stringify(recovered)) ? saved.id : 0;
        }
      }
    } catch (e) {
      /* first visit */
    }
    build();
    side();
    commit();
    marks();
    panel();
    picks();
    bar();
    fit();
    if (!STEPS[Z.ins] && Z.at.draw && Z.at.draw.o.length && !cur.draw) borrow('draw', Z.at.draw, tuck);
    if (back) {
      hello();
      done();
    } else home_(true);
    if (d && d.lab) setTimeout(() => window.Library && Library.open(d.lab, 0, true), 0);
  };
  const hotSwap = window.claude && window.claude.hot;
  if (hotSwap && hotSwap.snapshot)
    hotSwap.snapshot(() => ({
      Z: pack(),
      U,
      mesh: MESH,
      v: 3,
      home: !$('start').hidden,
      lab: window.Library ? Library.state() : null,
    }));
  if (hotSwap && hotSwap.ready) hotSwap.ready(start);
  else start((hotSwap && hotSwap.data) || {});
  window.knotPage = {
    save,
    video,
    cards,
    get shelfPending() {
      return shelfPending;
    },
    keep(id, e) {
      let o = shelf.find(q => q.id == id);
      if (!o) o = { id: 1 + max(0, ...shelf.map(q => q.id)) };
      Object.assign(o, e, { t: Date.now() });
      shelf = [o, ...shelf.filter(q => q != o)];
      stash();
      return o.id;
    },
    toChart(q) {
      leave();
      here.chart = 'design';
      go('chart', craft.fresh(), { play: false });
      lent_ = q;
      try {
        craft.click({ cf: 'knot' });
      } finally {
        lent_ = null;
      }
    },
    go: (i, q = {}, l = {}) => {
      begin(i);
      go(
        i,
        i == 'draw'
          ? clean({
              ...drawFresh(),
              ...l,
              ...q,
              o: (q.o || []).map(o => ({ kind: 'eq', n: 4, pat: 'sq', closed: false, sym: 1, mir: false, ...o })),
            })
          : cleanAt(i, { ...preset(i, 0), ...INS[i].fresh(), ...q, ...l }),
      );
    },
    open_: (i, d) => {
      begin(i);
      go(i, cleanAt(i, d), { play: false });
    },
    craft,
    home: home_,
    leave,
    fresh: fresh_,
    goStep,
    setTool,
    here: () => here,
    shelf: () => shelf,
    chosen,
    flatKnot,
    LOOKS,
    PAL,
    ORDER,
    EX,
    preset,
    get state() {
      return { Z, D, U, pic, knot, plan, V, clock, playing, TL, ms };
    },
    run,
    scene,
    sel: () => sel,
    choose,
    tuned,
    invent,
    surprise,
    ghost: () => demo,
    over: () => over,
    load: () => load,
    grips,
    boxOf,
    edge,
    fromSVG,
    clean,
    cleanAll,
    vector,
    shot,
    set,
    play,
    done,
    build,
    eye,
    at: t => {
      playing = false;
      ready();
      clock = t;
      bar();
      ask();
    },
    first,
    total,
    COLS,
    BRUSHES,
    sample,
    wear,
    inks,
    FEASTS,
  };
}
