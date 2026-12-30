/* The library on the page: a wall of patterns, and four steps for the one that is chosen: pattern, shape, play, take.
   What a pattern is lives in atlas.js; here is what a hand and an eye need. */
(function (root) {
  'use strict';
  const A = Atlas,
    G = Region,
    CO = Colour,
    PR = Prints,
    K = Knot,
    WO = World,
    ST = Stamps,
    FI = Finder,
    BD = Bend,
    $ = i => document.getElementById(i),
    { min, max, abs, round, floor, ceil, hypot, sqrt } = Math,
    clamp = G.clamp,
    TAU = 2 * Math.PI;
  // Budget transient work only. A narrow desktop window is not a phone.
  // Missing hardware hints leave touch devices on the regular mobile tier.
  const mobile = navigator.userAgentData?.mobile || matchMedia('(pointer: coarse)').matches,
    limited = mobile && (navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 2),
    previewInterval = limited ? 50 : mobile ? 1000 / 30 : 0,
    thumbDensity = limited ? 1.25 : mobile ? 1.5 : 2,
    sliceMs = limited ? 5 : mobile ? 7 : 10;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches,
    narrow = matchMedia('(max-width:860px) and (min-height:501px),(max-width:479px)'),
    esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'),
    pick = L => L[floor(Math.random() * L.length)],
    page = () => root.knotPage;
  const canvas = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    svg = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  /* ---------- colours ---------- */
  const own = (name, gr, mix) => ({ name, gr: '#' + gr, mix: mix.split(' ').map(c => '#' + c), gp: '' });
  const MORE = [
    own('Butter', 'f7e3a1', '29448a d8452e 2f7d5c fffaf0'),
    own('Midnight', '0e1a2f', 'f7e8c4 f2724b 52a7b8 c7d36f'),
    own('Terrazzo', 'f4efe6', '3f6f8f d9634c e8b04a 5f8f72'),
    own('Blueprint', '1d4e89', 'f2f6fa 9cc4e4 ffd166 7fb2d9'),
    own('Mango', 'ffb627', '7a1e12 fffaf0 d9432a 1b6b5a'),
    own('Sorbet', 'ffd9cf', 'd8405a 3d5a80 ffb545 1f8577'),
    own('Olive press', '5b6236', 'f4ecd0 d8c25a e07a4b 262b1b'),
    own('Concrete', '555e6a', 'f0f0ea f2c14e c3ccd5 1d2329'),
    own('Aubergine', '3a1d3f', 'f3d9c9 e87a5d b98bd0 f2c14e'),
    own('Mint', 'cfe8dc', '14524a e0573d fffaf0 4d9a83'),
    own('Brick', 'a13f2b', 'f7e6cf 2a1a16 f0a54a 86b8ad'),
  ];
  const feast = id => CO.FEASTS.find(f => f.id == id),
    SETS = [
      { id: 'every', name: 'Everyday', themes: [...feast('every').themes, ...MORE] },
      ...['cloth', 'season', 'birthday', 'wedding'].map(feast),
      {
        id: 'feast',
        name: 'Feasts',
        themes: CO.order()
          .filter(f => f.at)
          .flatMap(f => f.themes.map(t => ({ ...t, name: t.name, of: f.name }))),
      },
    ],
    setOf = n => SETS.flatMap(s => s.themes).find(t => t.name == n),
    dress = t => ({ gr: t.gr, mix: t.mix.slice(), edge: t.edge || '', name: t.name });
  const DRESS = {
      wall: 'Butter',
      classic: 'Blueprint',
      star: 'Lacquer',
      knot: 'Peacock',
      braid: 'Mint',
      border: 'Aubergine',
      line: 'Mango',
      quasi: 'Terrazzo',
      nature: 'Midnight',
      grow: 'Moss',
      number: 'Brick',
      panel: 'Night',
      grid: 'Sorbet',
      mine: 'Paper',
      lock: 'Terrazzo',
      art: 'Concrete',
    },
    FIRST = {
      wall: 'p4g',
      classic: 'yam',
      star: 'star8',
      knot: 'free',
      braid: 'frame',
      border: '1',
      line: 'gosper',
      quasi: 'penrose',
      nature: 'maze',
      grow: 'vine',
      number: 'torus',
      panel: '17',
      grid: 'elephant',
      mine: 'dots',
      lock: 'elephant',
      art: 'blocks',
    };

  for (const f of A.FAM) {
    if (!DRESS[f.id] || !setOf(DRESS[f.id])) DRESS[f.id] = f.colours && setOf(f.colours) ? f.colours : 'Midnight';
    if (FIRST[f.id] == null) FIRST[f.id] = (f.kinds[0] || [''])[0];
  } // families that came as an idea

  /* ---------- state ---------- */
  // how a drawing appears when it is played or saved as a film
  const WAYS = [
      ['grow', 'It grows'],
      ['live', 'Never still'],
      ['bloom', 'From the middle'],
      ['sweep', 'From the top'],
      ['spark', 'Here and there'],
    ],
    PACES = [
      [3, 'Quick'],
      [6, 'Calm'],
      [10, 'Slow'],
    ];
  const PAGES = [
      ['1:1', 'Square', 300, 300],
      ['4:5', 'Portrait', 264, 330],
      ['9:16', 'Story', 219, 390],
      ['16:9', 'Wide', 390, 219],
      ['A4', 'A4', 255, 360],
      ['3:1', 'Banner', 450, 150],
      ['6:1', 'Long print', 900, 150],
      ['14:1', 'Scroll', 2100, 150],
      ['1:6', 'Hanging scroll', 150, 900],
    ],
    FACES = Letters.FONTS,
    SHAPES = [
      ['page', 'Page'],
      ['word', 'Words'],
      ['every', 'Everyday'],
      ['world', 'Round the world'],
      ['silly', 'Silly'],
      ['own', 'Your own'],
    ],
    HOWS = [
      ['border', 'Border'],
      ['halves', 'Halves'],
      ['patches', 'Patches'],
    ];
  const STEPS = [
    ['pattern', 'Pattern'],
    ['shape', 'Shape'],
    ['play', 'Play'],
    ['take', 'Take'],
  ];
  let S = null,
    ui = {
      step: 'pattern',
      part: 'a',
      shapes: 'page',
      set: 'every',
      rule: false,
      more: false,
      tool: '',
      px: 1080,
      clear: false,
    },
    home = { id: 0 }, // the shelf item that this drawing is; 0: not on the shelf yet
    dirty = false,
    hist = [],
    homes = [], // for every step in hist: which item it belongs to
    hi = -1,
    V = { k: 1, x: 0, y: 0 },
    W = 0,
    H = 0,
    snug = true,
    open_ = false,
    asked = 0,
    grow = 1,
    growFor = 2100, // milliseconds
    t0 = 0,
    note = '',
    busy = false,
    photo = null,
    job = 0,
    stroke = null;
  const begin_ = (f, k) => {
      const q = A.start(f, k || FIRST[f]);
      if (f == 'mine') q.img = idNow() || example();
      // made of what it hides, not of dots thrown at random
      if (f == 'stereo') Object.assign(q.p, { tex: 'mini', mini: 'same' });
      return q;
    },
    fresh = (f, k) => ({
      v: 1,
      a: begin_(f, k),
      b: null,
      how: 'border',
      share: 0.35,
      turn: 0,
      shape: A.by[f].first ? { ...A.by[f].first } : { t: 'page', r: A.by[f].page || '1:1' },
      col: dress(setOf(DRESS[f])),
      w: 34,
      rim: 5,
      air: 5,
      edge: 7,
    });
  const wordText = s => s.slice(0, 60).replace(/[\uD800-\uDBFF]$/, '');
  function clean(s) {
    if (!s || typeof s != 'object') return null;
    const a = A.clean(s.a),
      b = s.b ? A.clean(s.b) : null;
    if (!a || (s.b && !b)) return null;
    if (s.src && typeof s.src == 'object')
      revive(
        Object.fromEntries(
          Object.entries(s.src)
            .slice(0, 5)
            .filter(
              ([k, u]) =>
                /^[a-z0-9]{1,24}$/.test(k) &&
                typeof u == 'string' &&
                (/^data:image\/(png|jpeg|webp);base64,/.test(u) || u.startsWith(Solids.HEAD)) &&
                u.length < 3e6,
            ),
        ),
      );
    if (a.img == DEMO || b?.img == DEMO) example();
    if (s.col && s.col.raw && a.f == 'mine') a.p.own = false;
    const f = fresh(a.f, a.k),
      hex = c => /^#[0-9a-f]{6}$/i.test(c),
      z = s.shape || {};
    f.a = a;
    f.b = b;
    if (HOWS.some(h => h[0] == s.how)) f.how = s.how;
    if (/^(fit|follow|rise|turn|cut)$/.test(s.lead)) f.lead = s.lead;
    for (const [k, lo, up] of [
      ['share', 0, 1],
      ['turn', 0, 180],
      ['w', 14, 46],
      ['rim', 0, 14],
      ['air', 0, 16],
      ['edge', 0, 24],
    ])
      if (Number.isFinite(+s[k])) f[k] = clamp(+s[k], lo, up);
    if (s.hollow === true) f.hollow = true;
    if (WAYS.some(w => w[0] == s.way)) f.way = s.way;
    if (PACES.some(p => p[0] == s.pace)) f.pace = s.pace;
    if (s.col && hex(s.col.gr) && Array.isArray(s.col.mix)) {
      const m = s.col.mix.filter(PR.valid).slice(0, 6);
      if (m.length)
        f.col = {
          gr: s.col.gr,
          mix: m,
          edge: hex(s.col.edge) ? s.col.edge : '',
          name: String(s.col.name || '').slice(0, 40),
          ...(s.col.raw === true ? { raw: true } : {}),
        };
    }
    if (z.t == 'page' && PAGES.some(p => p[0] == z.r)) f.shape = { t: 'page', r: z.r };
    else if (z.t == 'word' && typeof z.s == 'string' && z.s.trim())
      f.shape = {
        t: 'word',
        s: wordText(z.s),
        face: FACES.some(q => q[0] == z.face) ? z.face : 'bold',
        fat: clamp(+z.fat || 0, 0, 1),
      };
    else if ((z.t == 'stamp' && ST.LIST.some(l => l[0] == z.k)) || (z.t == 'world' && WO.all.some(w => w.k == z.k)))
      f.shape = { t: z.t, k: z.k };
    else if (z.t == 'own' && Array.isArray(z.L)) {
      const L = z.L.slice(0, 200)
        .filter(Array.isArray)
        .map(P =>
          P.slice(0, 3000)
            .filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
            .map(p => [clamp(p[0], -470, 470), clamp(p[1], -470, 470)]),
        )
        .filter(P => P.length > 2);
      if (L.length) f.shape = { t: 'own', L };
    }
    if (z.t == 'own' && f.shape.t != 'own') return null;
    return f;
  }
  /* ---------- work by hand ---------- */
  const visit = new Map(), // since the drawing was opened: the last part made by hand in each family, the last outline and word
    copy = o => JSON.parse(JSON.stringify(o)),
    byHand = q =>
      !q
        ? []
        : [
            q.ink?.length && !(q.f == 'wall' && JSON.stringify(q.ink) == JSON.stringify(starter(q))) && q.ink,
            q.edge,
            q.cuts,
            q.fig,
            ...(Array.isArray(q.p.path) ? q.p.path.map(t => t.fig) : []),
          ]
            .filter(Boolean)
            .map(o => JSON.stringify(o)),
    handOf = s => [...byHand(s.a), ...byHand(s.b), ...(s.shape.t == 'own' ? [JSON.stringify(s.shape.L)] : [])],
    typedIn = q => A.by[q.f].knobs.some(n => n.text && q.p[n.k] !== n.d),
    remember = () => {
      const hand = handOf(S);
      for (const q of [S.a, S.b])
        if (q && (byHand(q).length || typedIn(q)))
          for (const k of [q.f, q.f + ':' + q.k]) visit.set(k, { q: copy(q), home, hand });
      const z = S.shape,
        w = visit.get('word');
      if (z.t == 'own') visit.set('own', { z: copy(z), home, hand });
      // a word that Surprise me chose does not replace a word that was typed
      if (z.t == 'word' && (!w || !WORDS.includes(z.s) || WORDS.includes(w.z.s))) visit.set('word', { z: copy(z) });
    },
    forget = q => [q.f, q.f + ':' + q.k].forEach(k => visit.delete(k)),
    turnTo = (s, from) => {
      // go on with another drawing. If work by hand is missing from it, this one stays on the shelf by itself
      const next = handOf(s);
      if (handOf(S).some(h => !next.includes(h))) {
        tuck();
        home = { id: 0 };
      }
      if (from?.home && String(from.hand) == String(next)) home = from.home;
      S = s;
    };
  const commit = () => {
      remember();
      const s = JSON.stringify(S);
      if (s == hist[hi]) return;
      homes = homes.slice(max(0, hi - 60), hi + 1);
      homes.push(home);
      hist = hist.slice(max(0, hi - 60), hi + 1);
      hist.push(s);
      hi = hist.length - 1;
      if (hi > 0) dirty = true;
      undo();
    },
    undo = () => {
      $('lundo').disabled = hi < 1;
      $('lredo').disabled = hi >= hist.length - 1;
    },
    step = d => {
      if (!hist[hi + d]) return;
      hi += d;
      home = homes[hi];
      dirty = true; // the shelf may already hold the state we just left
      const was = JSON.stringify(S.shape);
      S = JSON.parse(hist[hi]);
      remember();
      undo();
      if (JSON.stringify(S.shape) != was) {
        snug = true;
        ui.shapes = shapeTab(S.shape);
      }
      if (!S.b) ui.part = 'a';
      grow = 1;
      change({ previous: hi - d });
    };

  /* ---------- regions ---------- */
  const regions = new Map(),
    grid = (w, h, f) => {
      const c = canvas(w, h),
        x = c.getContext('2d', { willReadFrequently: true });
      x.translate(w / 2, h / 2);
      f(x);
      const d = x.getImageData(0, 0, w, h).data,
        a = new Uint8Array(w * h);
      for (let i = 0; i < a.length; i++) a[i] = d[4 * i + 3];
      return G.mask(a, w, h);
    },
    ready = new Set(),
    faceOf = z => FACES.find(f => f[0] == z.face) || FACES[0],
    fontOf = (z, n) => {
      const [, , w, name] = faceOf(z);
      return `${w} ${n}px "${name}","Noto Sans","Noto Sans Thai","Noto Sans CJK SC","Noto Sans Arabic",system-ui,sans-serif`;
    };
  function laid(z) {
    // words as large as they fit, broken into as many lines as makes them largest
    const m = canvas(2, 2).getContext('2d');
    m.font = fontOf(z, 100);
    const words = z.s.trim().split(/\s+/),
      given = z.s
        .trim()
        .split(/\n+/)
        .map(l => l.trim())
        .filter(Boolean),
      ways = given.length > 1 ? [given] : [];
    if (!ways.length)
      for (let n = 1; n <= min(4, words.length); n++) {
        let best = null;
        const total = words.join(' ').length,
          L = [];
        let l = '';
        for (const w of words) {
          const t = l ? l + ' ' + w : w;
          if (l && t.length > (total / n) * 1.08 && L.length < n - 1) {
            L.push(l);
            l = w;
          } else l = t;
        }
        L.push(l);
        best = L;
        ways.push(best);
      }
    const joined = /[\u0600-\u08ff\u0900-\u0dff\u1800-\u18af]/.test(z.s),
      fat = 1 + 9 * (z.fat || 0),
      gap = joined ? '0px' : fat * 1.7 + 1 + 'px',
      sized = L => {
        m.letterSpacing = gap;
        const q = L.map(t => {
            const r = m.measureText(t);
            return {
              t,
              l: r.actualBoundingBoxLeft,
              w: r.actualBoundingBoxLeft + r.actualBoundingBoxRight,
              u: r.actualBoundingBoxAscent,
              d: r.actualBoundingBoxDescent,
            };
          }),
          w = max(...q.map(r => r.w)) + 2 * fat,
          h = q.reduce((s, r) => s + r.u + r.d + 14, -14) + 2 * fat;
        return { q, w, h, k: min(860 / w, 580 / h, 6.4) };
      };
    const best = ways.map(sized).reduce((a, b) => (b.k > a.k ? b : a)),
      k = best.k / G.STEP,
      gw = ceil(best.w * k) + 16,
      gh = ceil(best.h * k) + 16;
    return { best, k, gw, gh, gap, fat };
  }
  function lettering(z) {
    const { best, k, gw, gh, gap, fat } = laid(z);
    return grid(gw, gh, x => {
      x.scale(k, k);
      x.font = fontOf(z, 100);
      x.letterSpacing = gap;
      x.lineJoin = 'round';
      x.lineWidth = fat * 2;
      let y = -best.h / 2 + fat;
      for (const r of best.q) {
        x.strokeText(r.t, -r.w / 2 + r.l, y + r.u);
        x.fillText(r.t, -r.w / 2 + r.l, y + r.u);
        y += r.u + r.d + 14;
      }
    });
  }
  const poly = (x, L, k = 1 / G.STEP) => {
      x.beginPath();
      for (const P of L) P.forEach((p, i) => (i ? x.lineTo(p[0] * k, p[1] * k) : x.moveTo(p[0] * k, p[1] * k)));
      x.fill('evenodd');
    },
    stampOf = k =>
      K.outline({
        pts: ST.LIST.find(l => l[0] == k)[2].map(p => [p[0] * 100, p[1] * 100, ...(p[2] ? [1] : [])]),
        closed: true,
      }).map(p => [p[0] * 2.9, p[1] * 2.9]);
  function regionOf(z) {
    if (z.t == 'word') {
      const f = z.face + [...new Set(z.s)].sort().join('');
      if (!ready.has(f) && document.fonts && document.fonts.load) {
        ready.add(f);
        const had = document.fonts.check(fontOf(z, 100), z.s);
        Promise.race([
          Promise.resolve(Letters.fetchCss([faceOf(z)])).then(() => document.fonts.load(fontOf(z, 100), z.s)),
          new Promise(r => setTimeout(r, 6000)),
        ]).then(
          L => {
            if (had && !(L && L.length)) return;
            if (typing) {
              draft();
              return;
            }
            for (const k of [...regions.keys()]) if (k.includes('"word"')) regions.delete(k);
            if (open_ && S.shape.t == 'word') {
              made.clear();
              shared.clear();
              snug = true;
              change({ quiet: true });
            }
          },
          () => 0,
        );
      }
    }
    const k = JSON.stringify(z);
    if (regions.has(k)) return regions.get(k);
    let R;
    if (z.t == 'page') {
      const p = PAGES.find(p => p[0] == z.r);
      R = G.page(p[2], p[3]);
    } else if (z.t == 'word') R = lettering(z);
    else if (z.t == 'world') R = grid(430, 430, x => WO.draw(x, WO.all.find(w => w.k == z.k).ops, 396));
    else if (z.t == 'stamp') {
      const P = stampOf(z.k);
      R = grid(430, 430, x => poly(x, [P]));
    } else {
      const b = G.boxOf(z.L),
        w = 2 * ceil(max(abs(b[0]), abs(b[2])) / G.STEP) + 12,
        h = 2 * ceil(max(abs(b[1]), abs(b[3])) / G.STEP) + 12;
      R = grid(w, h, x => poly(x, z.L));
    }
    if (!R.rings.length) R = G.page(300, 300);
    regions.set(k, R);
    if (regions.size > 24) regions.delete(regions.keys().next().value);
    return R;
  }

  /* ---------- from the state to a picture ---------- */
  const made = new Map(),
    shared = new Map();
  let pics = [],
    look = null,
    R0 = null,
    last = 0,
    quick = false;
  const figs = new WeakMap();
  let figN = 0;
  const figKey = F => {
    if (!figs.has(F)) figs.set(F, 'f' + ++figN);
    return figs.get(F);
  };
  // Cuts hold for the crossings they were made on: the same kind, size and seed, in the same shape
  const ground = () => {
      const z = clean(S), // as a file would bring it back
        s = JSON.stringify([z.shape, z.b ? [z.how, z.share, z.turn] : 0]);
      return String([...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7));
    },
    loosen = () => {
      let gone = false;
      for (const q of [S.a, S.b])
        if (q?.cuts && (q.cuts.of != A.cutOf(q) || q.cuts.on != ground())) {
          delete q.cuts;
          gone = true;
        }
      if (gone) complain('The crossings have moved, so your cuts were cleared. Undo brings them back.');
    };
  function layout() {
    const t = performance.now();
    const R0 = regionOf(S.shape);
    const key = JSON.stringify(S.shape);
    let RR;
    if (S.b) {
      const k = [key, S.how, S.share, S.turn].join('|');
      if (!shared.has(k)) {
        shared.set(k, A.split(S, R0));
        if (shared.size > 8) shared.delete(shared.keys().next().value);
      }
      RR = shared.get(k);
    }
    const parts = A.prepareParts(S, R0, RR).map(({ q, R, c, l, pal }, i) => {
      const F = A.by[q.f],
        needs = F.ribbon || F.idea || q.fx || q.f == 'line' || q.f == 'mine' || q.f == 'art' || q.f == 'knot',
        k = [
          S.lead || '',
          q.fig ? figKey(q.fig) + JSON.stringify({ ...q, fig: 0 }) : JSON.stringify(q),
          i ? 'b' : 'a',
          S.b ? [S.how, S.share, S.turn].join('|') : '',
          key,
          needs ? JSON.stringify(l.st) : '',
          quick && (F.idea || ['nature', 'mine', 'knot'].includes(q.f) || (q.f == 'line' && q.k == 'maze')),
        ].join('|');
      return { q, l, k, c, R, pal };
    });
    return { parts, R0, look: parts[0].l, t };
  }
  function colourPart(p, { q, c, pal }) {
    p.ground = pal[0];
    p.pal = A.inks(p) || (q.f == 'mine' && S.col.raw ? [p.ground, ...c.mix.map(PR.tint)] : pal);
    return p;
  }
  function build(plan = layout()) {
    alive = null;
    ({ R0, look } = plan);
    pics = plan.parts.map(part => {
      const { q, l, k, R, p: prepared } = part;
      let p = made.get(k);
      if (!p) {
        p = prepared || A.make(q, R, { ...l, quick });
        made.set(k, p);
        // Keep a split drawing's two expensive parts, not a history of
        // raster sheets and traced paths. Undo stores recipes separately.
        const dense = [...made].filter(([, v]) => v.loops || heavy(v.part, v.R));
        if (dense.length > 2) made.delete(dense[0][0]);
        if (made.size > (limited ? 5 : mobile ? 8 : 14)) made.delete(made.keys().next().value);
      } else {
        made.delete(k);
        made.set(k, p);
      }
      return colourPart(p, part);
    });
    last = performance.now() - plan.t;
  }
  const layers = {},
    lend = n => (w, h) => {
      const c = layers[n] || (layers[n] = canvas(w, h));
      if (c.width != w || c.height != h) {
        c.width = w;
        c.height = h;
      }
      return c;
    };
  function picture(c, w, h, k, x, y, o) {
    // the whole picture on any canvas; o: { u, bg, n: which spare canvas }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (o.bg) {
      c.fillStyle = o.bg;
      c.fillRect(0, 0, w, h);
    }
    c.setTransform(k, 0, 0, k, x, y);
    const region = o.region || R0;
    if (region.page && !o.bare) {
      c.fillStyle = o.ground || S.col.gr;
      const b = boxNow(region, o.frame);
      c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    }
    const draw = o.sliced ? A.paintSteps : A.paint;
    return draw(c, o.frame || pics, { u: o.u, way: S.way, lend: lend(o.n || 'x'), edge: S.edge, ink: o.ink || look.ink, R: region, seam: true });
  }
  const pace = () => S.pace || 6; // seconds until a moving picture is back where it began
  let alive = null; // { t0 }: it is moving on the screen now
  const moves = () => !S.b && (A.by[S.a.f].moves ? A.by[S.a.f].moves(S.a) : S.way == 'live' && !!A.by[S.a.f].live),
    // the ways that would show in this drawing: a braid or a knot is one thread and has only its own
    ways = () => {
      if (isLong() || A.by[S.a.f].moves) return [];
      const L = pics.flatMap(p => p.layers),
        parts = L.length && L.every(l => !l.plan && !l.art);
      return WAYS.filter(([k]) => (k == 'live' ? !S.b && A.by[S.a.f].live : k == 'grow' || parts));
    },
    frame = (t, o, R0_ = R0) => {
      // the picture at a moment, 0 to 1, of its loop; without t: at rest
      const p = A.make(S.a, R0_, { ...look, ...o, t });
      p.pal = A.palette(look);
      p.ground = R0_.page ? S.col.gr : A.innerGround(S.col.gr);
      p.pal = [p.ground, ...p.pal.slice(1)];
      return [p];
    };
  const boxNow = (R = R0, frame = pics) => {
    if (frame.length == 1 && frame[0].room) return frame[0].room;
    const b = R.box,
      m = R.page ? 0 : 26 + S.edge;
    return [b[0] - m, b[1] - m, b[2] + m, b[3] + m];
  };
  const isLong = (R = R0) => {
      const b = R.box,
        q = (b[2] - b[0]) / (b[3] - b[1]);
      return !!R.page && (q > 3.5 || q < 0.28);
    },
    stroll = (t, R = R0) => {
      // a long print is seen from close by, at a place t from its beginning to its end
      const b = R.box,
        w = b[2] - b[0],
        h = b[3] - b[1],
        lies = w > h,
        k = lies ? min((H * 0.86) / h, (W * 1.9) / h) : min((W * 0.86) / w, (H * 1.9) / w),
        e = 14,
        run = (lies ? w * k - W : h * k - H) + 2 * e;
      return {
        k,
        x: lies ? e - t * run - b[0] * k : W / 2 - ((b[0] + b[2]) / 2) * k,
        y: lies ? H / 2 - ((b[1] + b[3]) / 2) * k : e - t * run - b[1] * k,
      };
    };
  let walk = null; // { t0, long }: walking along a long print
  function fitted(R, frame) {
    if (isLong(R) && !ui.whole) return stroll(0, R);
    const b = boxNow(R, frame),
      p = min(W, H) * 0.05 + 6,
      k = min((W - 2 * p) / (b[2] - b[0]), (H - 2 * p) / (b[3] - b[1]));
    return { k, x: W / 2 - ((b[0] + b[2]) / 2) * k, y: H / 2 - ((b[1] + b[3]) / 2) * k };
  }
  function fit() {
    Object.assign(V, fitted(R0, pics));
    snug = true;
  }
  let preview = null, lastMotion = -Infinity;
  const ask = () => {
      if (!asked && open_) asked = requestAnimationFrame(paint);
    },
    hot = () => (CO.apart(S.col.gr, '#ff5a3c') > 0.3 ? '#ff5a3c' : look.light ? '#0b4a54' : '#ffe08a');
  function paint(time) {
    asked = 0;
    if (!open_ || !W || (active && !splash)) return; // rings run while the new picture is made
    // Only skip in-between frames. Loop phase uses elapsed time, and
    // resize, stop and the settled image always paint immediately.
    if (previewInterval && time != null && (alive || walk || grow < 1) && !typing) {
      if (time - lastMotion < previewInterval - 0.5) return ask();
      lastMotion = time;
    } else lastMotion = -Infinity;
    if (typing) {
      const c = $('lcv').getContext('2d');
      draftPaint(c, $('lcv').width / W);
      $('lfit').hidden = true;
      return;
    }
    const long = isLong();
    $('lfit').hidden = snug && !long;
    $('lfit').textContent = long && snug && !walk ? (ui.whole ? 'Come closer' : 'See all of it') : 'Fit';
    if (walk) {
      const t = clamp((performance.now() - walk.t0) / walk.long, 0, 1);
      Object.assign(V, stroll(t * t * (3 - 2 * t)));
      snug = false;
      if (t < 1) ask();
      else walk = null;
    }
    const c = $('lcv').getContext('2d'),
      d = $('lcv').width / W,
      w = $('lcv').width,
      h = $('lcv').height;
    if (grow < 1) {
      grow = clamp((performance.now() - t0) / growFor, 0, 1);
      ask();
    }
    if (alive) {
      pics = frame(((performance.now() - alive.t0) / 1000 / pace()) % 1, { quick: true, fine: 620 });
      ask();
    }
    const sheet = R0.page ? '#0b2e34' : S.col.gr;
    if (preview && grow === 1 && preview.frame.length === pics.length && pics.every((p, i) => p === preview.frame[i]) &&
        preview.c.width === w && preview.c.height === h &&
        preview.x === V.x && preview.y === V.y && preview.k === V.k) {
      c.resetTransform();
      c.drawImage(preview.c, 0, 0);
    } else picture(c, w, h, V.k * d, V.x * d, V.y * d, { u: grow, bg: sheet, n: 'screen' });
    const lit = A.by[P().f].relief;
    if (splash && !active && performance.now() - splash > 1300) splash = 0;
    if (splash) ask();
    if (lit && pics.length && (turn?.on || splash || (ui.rule && ui.step == 'pattern'))) {
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      const b = pics[S.b && ui.part == 'b' ? 1 : 0].R.box;
      c.drawImage(answer(lit, b), b[0], b[1], b[2] - b[0], b[3] - b[1]);
    } else if (ui.rule && ui.step == 'pattern') {
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      const p = pics[S.b && ui.part == 'b' ? 1 : 0];
      if (p.rule && p.rule.length) {
        c.save();
        c.clip(A.outline(p.R), 'evenodd');
        c.globalAlpha = 0.72;
        c.fillStyle = p.ground;
        const b = p.R.box;
        c.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        c.restore();
        A.paintRule(c, p, V.k * d, hot());
      }
    }
    if (ui.trace && /sketch|figure/.test(ui.tool) && album.get(ui.trace)) {
      const g = album.get(ui.trace).canvas,
        k = 600 / max(g.width, g.height);
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      c.fillStyle = '#0b2e34';
      c.fillRect(-2000, -2000, 4000, 4000);
      c.drawImage(g, (-g.width * k) / 2, (-g.height * k) / 2, g.width * k, g.height * k);
    }
    if (ui.tool == 'snip') {
      const p = pics[S.b && ui.part == 'b' ? 1 : 0],
        at = P().cuts?.at || [];
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      for (const z of p.spots || []) {
        if (!at.some(q => q[2] && hypot(q[0] - z.p[0], q[1] - z.p[1]) < 1)) continue;
        c.beginPath();
        c.arc(z.at[0], z.at[1], 4 / V.k, 0, 7);
        c.lineWidth = 4 / V.k;
        c.strokeStyle = p.ground;
        c.stroke();
        c.lineWidth = 2 / V.k;
        c.strokeStyle = hot();
        c.stroke();
      }
    }
    if (stroke) {
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      c.lineCap = c.lineJoin = 'round';
      c.strokeStyle =
        ui.tool == 'ink'
          ? A.colAt(A.palette(look), inkOf())
          : ui.tool == 'mark'
            ? S.col.gr
            : ui.trace
              ? '#ff5a3c'
              : hot();
      c.lineWidth = /ink|mark/.test(ui.tool) ? penOf() : 3.5 / V.k;
      c.beginPath();
      stroke.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      c.stroke();
    }
  }
  let told = null; // the last one that was lit
  function answer(lit, b) {
    // what a stereogram hides, as if it stood there in the light: coarse while it moves
    const t = alive ? ((performance.now() - alive.t0) / 1000 / pace()) % 1 : 0,
      n = alive || turn?.on || splash ? 150 : 340,
      fell = splash ? clamp((performance.now() - splash) / 1300, 0, 1) : 1,
      q = P(),
      key = JSON.stringify([q, b, t, n, fell, S.shape]);
    if (told?.key != key) {
      const k = (1.4 * n) / max(b[2] - b[0], b[3] - b[1]),
        c = canvas(round((b[2] - b[0]) * k), round((b[3] - b[1]) * k));
      told = { key, c: drawRelief(lit(q, layout().parts[S.b && ui.part == 'b' ? 1 : 0].R, b, t, n, fell), c, 0, b) };
    }
    return told.c;
  }
  let pendingFrame = 0, pause = 0, lastDrag = -Infinity;
  function stopPreview() {
    cancelAnimationFrame(pendingFrame);
    clearTimeout(pause);
    pendingFrame = pause = 0;
    lastDrag = -Infinity;
  }
  function live() {
    loosen();
    if (slowEdit()) return; // change on release, without a coarse intermediate topology
    // A coarse weave may change connectivity. Keep the last valid picture
    // until the slider rests, then render once at the final settings.
    const defer = [S.a, S.b].some(q => q && (
      (q.f == 'knot' && (!R0.page || S.b || ['free', 'tri'].includes(q.k))) ||
      (q.f == 'line' && q.k == 'maze') || q.f == 'drum'
    ));
    const draw = time => {
      // Coalesce slider input into the latest recipe. Leave room for
      // painting when building the preceding draft was expensive.
      if (previewInterval && time != null) {
        const gap = max(previewInterval, min(120, last * 2));
        if (time - lastDrag < gap - 0.5) {
          pendingFrame = requestAnimationFrame(draw);
          return;
        }
        lastDrag = time;
      }
      pendingFrame = pause = 0;
      quick = !defer;
      build();
      if (snug) fit();
      ask();
    };
    if (defer || last > 60) {
      stopPreview();
      pause = setTimeout(draw, 120);
    } else if (!pendingFrame) pendingFrame = requestAnimationFrame(draw);
  }
  let previewUrl = '';
  function clearExport() {
    job++;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    $('lres')?.replaceChildren();
  }
  // Interactive edits are transactional. Only install completed geometry in
  // the cache and history. The synchronous API remains available to exporters.
  let interactive = false, active = null;
  const heavy = (q, R) => q && (
    ['morph', 'stereo', 'words'].includes(q.f) ||
    (q.f == 'knot' && (!R?.page || ['tri', 'free'].includes(q.k))) ||
    (q.f == 'drum' && (240 + 700 * q.p.pure) / q.p.size ** 2 > 0.9) // rounds by places: only the slow settings
  );
  const slowEdit = () => interactive && [S.a, S.b].some(q => heavy(q, S.b ? null : R0));
  const dialog = $('renderJob'), bar = dialog.querySelector('progress');
  function report(stage, fraction) {
    const label = $('renderLabel');
    if (label.textContent !== stage) label.textContent = stage;
    if (fraction == null) bar.removeAttribute('value');
    else bar.value = fraction;
  }
  function stopJob(success = false) {
    const task = active;
    if (!task) return;
    active = null;
    task.worker?.terminate();
    task.abort?.();
    dialog.close();
    task.resolve(success);
  }
  function cancelJob() {
    if (!active) return;
    hi = active.previous;
    stopJob();
    if (hi < 0) {
      hide();
      returnTo?.focus({ preventScroll: true });
      return;
    }
    S = JSON.parse(hist[hi]);
    home = homes[hi];
    pics.forEach((p, i) => (p.part = i ? S.b : S.a));
    ui.part = S.b ? ui.part : 'a';
    ui.shapes = shapeTab(S.shape);
    if (snug) fit();
    dock();
    undo();
    ask();
  }
  $('renderCancel').onclick = cancelJob;
  dialog.oncancel = e => {
    e.preventDefault();
    cancelJob();
  };
  const pauseWork = () => root.scheduler?.postTask ? root.scheduler.postTask(() => {}) : new Promise(r => setTimeout(r, 0));
  // A slice always ends between complete figures or strokes. The caller owns
  // the private canvas and only publishes it if the job is still current.
  async function drain(scan, stale, progress = () => {}) {
    while (!stale()) {
      const end = performance.now() + sliceMs;
      let step;
      do step = scan.next(); while (!step.done && performance.now() < end);
      if (step.done) return step.value;
      progress(step.value);
      await pauseWork();
    }
  }

  let canWork = typeof Worker != 'undefined' && location.protocol != 'file:';
  async function makePart(task, { q, R, l, pal }, stale, say = () => {}) {
    let p;
    let glyphs;
    if (canWork && q.f === 'words' && R.page && q.k !== 'ring') {
      glyphs = await drain(A.by.words.scan(q, R, { ...l, prepareMasks: true }), stale, v => say('Reading letters…', v));
      if (stale()) return;
    }
    if (q.f === 'words' && !glyphs) {
      // Curved and variable-width rows can request new glyph sizes while scanning.
      const letters = await drain(A.by.words.scan(q, R, l), stale, v => say('Shaping letters…', v));
      if (stale()) return;
      p = A.make(q, R, { ...l, letters });
    } else if (!canWork) p = A.make(q, R, l);
    else {
      let heard = false;
      const worker = task.worker || (task.worker = new Worker('render-worker.js'));
      const chunks = [];
      const data = await new Promise((resolve, reject) => {
        task.abort = resolve;
        worker.onerror = worker.onmessageerror = reject;
        worker.onmessage = ({ data }) => {
          heard = true;
          if (stale()) return;
          if (data.items) (chunks[data.index] ||= []).push(...data.items);
          else if (data.stage) say(data.stage, data.fraction);
          else resolve(data);
        };
        const { D, w, h, x0, y0 } = R,
          region = { D, w, h, x0, y0, page: R.page ? R.box.slice(2) : null };
        const sheet = q.f === 'stereo' && album.get(q.texture || q.img)?.canvas,
          style = glyphs ? { ...l, layout: glyphs.layout } : sheet ? { ...l, aspect: sheet.width / sheet.height } : l;
        const bitmapOK = !!root.ImageBitmapRenderingContext;
        worker.postMessage({ q, l: style, pal, region, bitmapOK, split: !!S.b, im: album.get(q.img)?.im, tint: album.get(q.tint)?.im, mesh: album.get(q.mesh)?.mesh },
          glyphs?.buffers || []);
      }).catch(error => {
        // It spoke, so it runs: this is a fault in the drawing itself.
        if (heard) throw error;
        // The page or the browser refuses workers. Draw here from now on.
        canWork = false;
      });
      if (stale()) return;
      if (!canWork) {
        worker.terminate();
        task.worker = task.abort = null;
        return makePart(task, { q, R, l, pal }, stale, say);
      }
      task.abort = null;
      task.scaleStamp = data.scaleStamp;
      if (data.vectors) {
        // A single Morph has delivered every contour. Release its worker
        // before allocating the paths and the staging canvas.
        if (q.f === 'morph' && !S.b) {
          worker.terminate();
          task.worker = null;
        }
        chunks.forEach((items, i) => (data.vectors.layers[i].items = items));
        const cut = data.sheet;
        if (cut) {
          const b = cut.box;
          cut.d = (x, y) => min(x - b[0], b[2] - x, y - b[1], b[3] - y);
        }
        p = { ...data.vectors, R: cut || R, part: q };
      } else p = A.make(q, R, { ...l, ...data });
    }
    await drain(A.tracePaths(p), stale, v => say('Tracing paths…', v));
    return p;
  }

  function prepare(plan, todo, o) {
    const task = { previous: o.previous ?? hi };
    active = task;
    const stale = () => task !== active;
    task.promise = new Promise(resolve => (task.resolve = resolve));
    stopSmall();
    report('Preparing…');
    if (hi < 0) steps(); // reserve the navigation height before measuring
    dialog.showModal();
    async function run() {
      await pauseWork();
      for (const part of todo) {
        if (stale()) return;
        part.p = made.get(part.k) || await makePart(task, part, stale, report);
      }
      if (stale()) return;
      if (W) {
        const frame = plan.parts.map(part => {
          part.p ||= made.get(part.k) || A.make(part.q, part.R, part.l);
          return colourPart(part.p, part);
        });
        const { k, x, y } = snug ? fitted(plan.R0, frame) : V,
          c = canvas(cv.width, cv.height),
          d = c.width / W;
        report('Painting…');
        if (task.scaleStamp) {
          // Only the resized texture crosses back. Clip and compose on the editor canvas.
          const scaled = await new Promise(resolve => {
            task.abort = resolve;
            const worker = task.worker;
            worker.onmessage = ({ data }) => resolve(data);
            worker.onerror = worker.onmessageerror = () => resolve(null);
            worker.postMessage({ scale: k * d });
          });
          if (stale()) return;
          task.abort = null;
          if (scaled?.sheet) Object.assign(frame[0].layers[0].stamp, { sheet: scaled.sheet, at: scaled.at });
        }
        const morph = frame.some(p => p.part?.f === 'morph');
        const ctx = c.getContext('2d');
        const scan = picture(ctx, c.width, c.height, k * d, x * d, y * d, {
          u: 1, bg: plan.R0.page ? '#0b2e34' : S.col.gr, frame, region: plan.R0, ink: plan.look.ink, sliced: true,
        });
        // picture() initializes the backing store synchronously. Give input
        // and the progress label a turn before the first dense compound fill.
        if (morph) {
          ctx.getImageData(0, 0, 1, 1);
          await pauseWork();
        }
        await drain(scan, stale, v => report('Painting…', v));
        if (morph && !stale()) await pauseWork();
        if (stale()) return;
        plan.preview = { frame, c, k, x, y };
      }
      stopJob(true);
      grow = 1;
      apply(plan, { ...o, grow: false });
    }
    run().catch(error => {
      if (stale()) return;
      console.error(error);
      cancelJob();
      if (open_) complain('Could not draw this pattern.');
      else $('oops').textContent = 'Could not draw this pattern.';
    });
    return task.promise;
  }
  function change(o = {}) {
    stopJob();
    clearExport();
    stopPreview();
    quick = false;
    loosen();
    const plan = layout();
    if (interactive) {
      const todo = plan.parts.filter(({ q, R }) => (canWork || q.f == 'words') && heavy(q, R));
      if (todo.length) return prepare(plan, todo, o);
    }
    apply(plan, o);
  }
  function apply(plan, o) {
    build(plan);
    preview = plan.preview;
    if (snug) fit();
    if (o.refresh) return ask();
    if (o.letters) {
      commit();
      return ask();
    }
    if (o.grow && !calm && !slowEdit()) {
      grow = 0;
      growFor = 2100;
      t0 = performance.now();
    }
    const e = document.activeElement;
    if (e && e.id == 'lword' && ui.step == 'shape') {
      $('lplay').disabled = false;
      faces();
    } else dock();
    commit();
    ask();
  }

  /* ---------- typing: the letters are on the page at once, the pattern follows when the hand rests ---------- */
  let typing = false,
    rest = 0,
    composing = false;
  const draft = () => {
    typing = true;
    const l = laid(S.shape),
      w = l.best.w * l.best.k,
      h = l.best.h * l.best.k,
      p = min(W, H) * 0.05 + 6,
      m = 26 + S.edge;
    V.k = min((W - 2 * p) / (w + 2 * m), (H - 2 * p) / (h + 2 * m));
    V.x = W / 2;
    V.y = H / 2;
    snug = true;
    grow = 1;
    ask();
  };
  function draftPaint(c, d) {
    const { best, k, gap, fat } = laid(S.shape),
      z = k * G.STEP,
      sheet = S.col.gr,
      col = A.palette(look);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = sheet;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(V.k * d * z, 0, 0, V.k * d * z, V.x * d, V.y * d);
    c.font = fontOf(S.shape, 100);
    c.letterSpacing = gap;
    c.lineJoin = 'round';
    let y = -best.h / 2 + fat;
    best.q.forEach((r, i) => {
      const x = -r.w / 2 + r.l;
      c.strokeStyle = look.ink;
      c.lineWidth = fat * 2 + S.edge / z;
      c.strokeText(r.t, x, y + r.u);
      c.strokeStyle = c.fillStyle = col[1 + (i % (col.length - 1))];
      c.lineWidth = fat * 2;
      c.strokeText(r.t, x, y + r.u);
      c.fillText(r.t, x, y + r.u);
      y += r.u + r.d + 14;
    });
    c.letterSpacing = '0px';
  }
  let letterTimer = 0;
  function finishLetters() {
    if (!letterTimer) return;
    clearTimeout(letterTimer);
    letterTimer = 0;
    if (slowEdit()) return change({ letters: true });
    quick = false;
    build();
    commit();
    ask();
  }
  function settle() {
    if (active) return;
    if (pendingFrame || pause || quick) {
      stopPreview();
      quick = false;
      build();
      if (snug) fit();
      commit();
      ask();
    }
    finishLetters();
    clearTimeout(rest);
    if (!typing) return;
    typing = false;
    quick = false;
    snug = true;
    if (slowEdit()) return change();
    build();
    fit();
    commit();
    faces();
    grow = calm ? 1 : 0.55;
    t0 = performance.now() - 2100 * 0.55;
    ask();
  }
  function typed(v) {
    if (!v.trim()) return;
    S.shape = { ...(S.shape.t == 'word' ? S.shape : { t: 'word', face: 'bold', fat: 0.05 }), s: wordText(v) };
    const f = faceOf(S.shape),
      L = Letters.forText(v);
    if (!L.includes(f)) S.shape.face = L[0][0];
    draft();
    clearTimeout(rest);
    rest = setTimeout(settle, 480);
  }
  const faces = () => {
    const b = $('faces');
    if (!b || S.shape.t != 'word') return;
    const L = Letters.forText(S.shape.s),
      t = [...S.shape.s.trim()].slice(0, 9).join('') || 'Abc',
      key = L.map(f => f[0]).join() + t;
    Letters.fetchCss(L);
    if (b.dataset.key != key) {
      b.dataset.key = key;
      b.innerHTML = L.map(
        f =>
          `<button type="button" data-l="face:${f[0]}" aria-label="${f[1]}" title="${f[1]}" style="font:${esc(Letters.css(f)).replace(/&#34;/g, "'")}">${esc(t)}</button>`,
      ).join('');
    }
    for (const e of b.children) e.setAttribute('aria-pressed', e.dataset.l == 'face:' + S.shape.face);
  };

  /* ---------- the panel ---------- */
  const cut = (v, n) => (v.length > n ? v.slice(0, n - 1).trim() + '…' : v),
    shown = v => String(+(+v).toFixed(2)).replace('-', '−'),
    P = () => (S.b && ui.part == 'b' ? S.b : S.a),
    F = () => A.by[P().f];
  const slide = (key, label, a, b, st, v, unit = '') =>
      `<label class="sl"><span>${label}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${v}" data-ln="${key}"><output data-u="${unit}">${shown(v)}${unit}</output></label>`,
    seg = (key, L, v) =>
      `<div class="seg">${L.map(([k, t]) => `<button type="button" data-l="${key}:${k}" aria-pressed="${k == v}">${t}</button>`).join('')}</div>`,
    tick = (key, label, on) =>
      `<label class="ck"><input type="checkbox" data-lk="${key}"${on ? ' checked' : ''}> ${label}</label>`,
    chips = (key, L, v, c = '') =>
      `<div class="chips ${c}">${L.map(([k, t]) => `<button type="button" data-l="${key}:${k}" aria-pressed="${k == v}">${t}</button>`).join('')}</div>`,
    road = q => n => {
      // a list of stages: tap one to change it
      const M = A.by[q.f],
        L = q.p[n.k],
        at = min(ui.stage || 0, L.length - 1),
        nm = x => n.path.find(o => o[0] == M.full(x).k)[1],
        st = M.full(L[at]),
        B = (l, t, on) =>
          `<button type="button" data-l="${l}"${on == null ? '' : ` aria-pressed="${on}"`}>${t}</button>`,
        sets = SETS.slice(0, 3).flatMap(s => s.themes),
        near = [...new Set([st.of, ...sets.map(t => t.name)])].filter(Boolean).slice(0, ui.allsets ? 99 : 9);
      return `<div class="road"><p class="lab">${n.label}</p><div class="stops" role="group" aria-label="${n.label}">${L.map((k, i) => B('stage:' + i, `${i + 1}. ${nm(k)}`, i == at)).join('')}${L.length < n.most ? B('stageadd', 'Add one') : ''}</div>
<div class="stagebox"><p class="lab">Stage ${at + 1} is</p><div class="chips">${n.path.map(([k, t]) => B('stageset:' + k, t, st.k == k)).join('')}</div>${
        st.k == 'new' ? `<div class="row">${B('stageset:new', 'Another one by chance')}</div>` : ''
      }${
        st.k == 'own' || ui.ownstage
          ? `<p class="lab">Make your own from</p><div class="row">${B('figure', ui.tool == 'figure' ? 'Drawing: go round the shape' : 'A line you draw', ui.tool == 'figure')}${B('figphoto', 'A picture')}${S.shape.t != 'page' ? B('figshape', 'The shape or word on the page') : ''}${B('anyfig', 'Any shape')}</div>${note ? `<p class="note" role="status">${esc(note)}</p>` : ''}`
          : ''
      }${slide('st.len', 'How long it lasts', 0.2, 4, 0.1, st.len || 1)}<div><p class="lab">How many are coloured</p>${chips('st.show', M.SHOW, st.show || 'all')}</div><div><p class="lab">Its colours</p><div class="chips"><button type="button" data-l="st.col:" aria-pressed="${!st.col}">Those of the picture</button>${near
        .map(t => {
          const c = colsOf(setOf(t));
          return `<button type="button" data-l="st.col:${t}" aria-pressed="${!!st.col && st.col.join() == c.join()}"><i class="bits">${c.map(v => `<b style="background:${v}"></b>`).join('')}</i>${t}</button>`;
        })
        .join(
          '',
        )}${ui.allsets ? '' : B('allsets', 'More')}</div></div><div class="row">${at ? B('stagego:-1', 'Earlier') : ''}${at < L.length - 1 ? B('stagego:1', 'Later') : ''}${L.length < n.most ? B('stagecopy', 'Copy') : ''}${L.length > 1 ? B('stagedel', 'Remove') : ''}</div></div><div class="row">${B('stagemix', 'Another road')}${B('stageflip', 'Turn it round')}</div></div>`;
    },
    knob = q => n =>
      n.path
        ? road(q)(n)
        : n.text
          ? `<label class="tx"><span class="lab">${n.label}</span><input type="text" data-lx="p.${n.k}" maxlength="${n.text}" value="${esc(q.p[n.k])}" autocomplete="off"></label>`
          : n.ck
            ? tick('p.' + n.k, n.label, q.p[n.k])
            : n.list
              ? `<div><p class="lab">${n.label}</p>${(n.list.length > 4 ? chips : seg)(
                  'p.' + n.k,
                  n.can ? n.list.filter(([v]) => v == q.p[n.k] || n.can(q, v)) : n.list,
                  q.p[n.k],
                )}</div>`
              : slide('p.' + n.k, n.label, n.a, n.b, n.step, q.p[n.k], n.unit || '');
  // a family that names a neighbour stands right after it
  const beside = L =>
    A.FAM.filter(f => A.by[f.near]).reduceRight((L, f) => {
      const M = L.filter(k => k != f.id);
      M.splice(M.indexOf(f.near) + 1, 0, f.id);
      return M;
    }, L);
  const ORDER_ = beside([
    'wall',
    'classic',
    'mine',
    'lock',
    'art',
    ...A.FAM.filter(f => f.idea).map(f => f.id),
    'star',
    'knot',
    'number',
    'braid',
    'border',
    'line',
    'quasi',
    'nature',
    'grow',
    'panel',
    'grid',
  ]);
  const LEADNAME = {
    fit: 'Whole figures',
    follow: 'Along the edge',
    rise: 'Pushed up',
    turn: 'Bands turn back',
    cut: 'Cut out',
  };
  const colsOf = t =>
    t
      ? t.mix
          .map(PR.tint)
          .filter(c => /^#[0-9a-f]{6}$/i.test(c))
          .slice(0, 5)
      : [];
  const missingPhoto = () =>
    [S.a, S.b].some(q => {
      if (!q) return false;
      if (q.f === 'stereo') {
        if (q.k === 'photo' && !album.has(q.img)) return true;
        if (q.p.tex === 'pic' && !album.has(q.texture || q.img)) return true;
        if (q.k === 'thing' && q.p.thing === 'file' && !album.has(q.mesh)) return true;
      } else if ((needsPic(q) || (q.f == 'mine' && q.k != 'found')) && !album.has(q.img)) return true;
      if (q.f != 'mine' && q.tint && !album.has(q.tint)) return true;
      return q.fig?.img && !album.has(q.fig.img);
    });
  // A page is also the safe drawing surface when a shape has no usable outline.
  const invalidDrawing = () =>
    (R0.page && S.shape.t != 'page') ||
    pics.some(p => p.error || (p.part?.f == 'mine' && p.part.k == 'found' && !p.part.unit));
  const pngShot = () => shot(isLong() ? min(12288, ui.px * 3) : ui.px);
  const tileLayer = () => {
    const layer = pics[0]?.layers[0];
    if (S.b || missingPhoto() || invalidDrawing() || pics[0]?.layers.length != 1) return null;
    if (!layer?.a || !layer.b || layer.repeatable === false) return null;
    return rectangle(layer) ? layer : null;
  };
  // one weave that lies flat and whole, so that it can be laid with cord or drawn by a pen
  const flatPlan = () => {
    const p = pics[0],
      l = p?.layers[0];
    return !S.b && p.layers.length == 1 && l.plan && (l.at || [0]).length == 1 && (R0.page || p.clip === false) ? l.plan : null;
  };
  const cordOf = () => ui.mm || 5;
  const needsPic = q => A.by[q.f].idea && (q.k == 'photo' || q.p.tex == 'pic');
  function pictureControls(q) {
    const model = q.f === 'stereo' && q.k === 'thing' && q.p.thing === 'file'
      ? `<div class="mine"><button type="button" class="${album.has(q.mesh) ? '' : 'main'}" data-l="model">${album.has(q.mesh) ? 'Open another model' : 'Open a model'}</button><p class="note">An OBJ file, the plain format of most 3D programs. It stays on this device.</p></div>`
      : '';
    return model + pictureChoice(q);
  }
  function pictureChoice(q) {
    if (!needsPic(q)) return '';
    if (q.f !== 'stereo') return `<div class="mine"><button type="button" class="${album.get(q.img) ? '' : 'main'}" data-l="ideapic">${album.get(q.img) ? 'Choose another picture' : 'Choose a picture'}</button><p class="note">It stays on this device.</p></div>`;
    const choose = (button, id, label) =>
      `<button type="button" class="${album.has(id) ? '' : 'main'}" data-l="${button}">${album.has(id) ? 'Change' : 'Choose'} ${label}</button>`;
    const depth = q.k === 'photo' ? choose('ideapic', q.img, 'hidden image') : '';
    const pattern = q.p.tex === 'pic' ? choose('texturepic', q.texture || q.img, 'pattern image') : '';
    const alpha = q.k === 'photo' && q.p.channel === 'alpha';
    const source = alpha && album.get(q.img)?.read;
    const mask = source?.F?.[3];
    const hint = !alpha ? '' : source && A.by.stereo.parts.opaquePhoto(source)
      ? 'This image is opaque. Brightness gives it depth. Use a transparent image for opacity.'
      : mask && !mask.some(a => a !== mask[0])
      ? 'This image has uniform opacity. Try Brightness or a PNG with transparent areas.'
      : 'Opaque pixels rise. Transparent pixels show the background. Try a transparent PNG.';
    const browse = q.texture && !root.Forbidden?.find(q) ? '<button type="button" data-l="browseTextures">Browse patterns</button>' : '';
    const reveal = source && root.Forbidden?.find(q)
      ? `<div class="row">${pattern && album.has(q.texture) ? '<button type="button" data-l="lightArt">Light painting</button>' : ''}<button type="button" data-l="relief">Reveal relief</button></div>`
      : '';
    return `<div class="mine">${reveal}${browse}${depth}${pattern}<p class="note">${hint} Images stay on this device.</p></div>`;
  }
  const bending = q => {
    // what every drawn pattern can go through afterwards
    const p = pics[S.b && ui.part == 'b' ? 1 : 0];
    if (!p || !A.canBend(p)) return '';
    const f = q.fx || BD.start(),
      on = !BD.idle(q.fx);
    return `<details id="lbend"${ui.bend ? ' open' : ''}><summary>Bend and loosen${on ? ' (in use)' : ''}</summary><div>${BD.KNOBS.filter(
      n => n.k != 'len' || f.wave,
    )
      .map(n => slide('fx.' + n.k, n.label, n.a, n.b, n.step, f[n.k]))
      .join(
        '',
      )}<div><p class="lab">Colours</p>${seg('fx.by', BD.PLACES, f.by)}</div>${on ? '<button type="button" data-l="unbend">Straight again</button>' : ''}</div></details>`;
  };
  function trialLesson(angle) {
    const steps = Projects.returnSteps(angle);
    const repeat = steps ? `after ${steps} steps, when` : 'when';
    return `Each step turns ${angle}° and moves outwards. The same direction returns ${repeat} the total turn is a multiple of 360°.`;
  }
  const VIEW = {
    pattern() {
      const q = P(),
        f = F(),
        d = min(thumbDensity, devicePixelRatio || 1),
        kb = L =>
          `<div class="kinds">${L.map(k => `<button type="button" data-l="kind:${k[0]}" aria-pressed="${k[0] == q.k}"${f.id == 'wall' ? ` title="${k[2]}"` : ''}><canvas width="${76 * d}" height="${76 * d}" data-pic="${k[0]}"></canvas>${k[1]}</button>`).join('')}</div>`,
        KL = f.kinds.filter(
          k =>
            (k[0] != 'found' || q.unit || (album.get(q.img) && album.get(q.img).repeat)) &&
            (f.id != 'lock' || k[0] != 'own' || q.fig || kept_),
        ),
        kinds = !f.kinds.length
          ? ''
          : f.photo
            ? `<p class="lab">Make it again from</p>${kb(KL.filter(k => k[2] == 'a'))}<p class="lab">Repeat it as</p>${kb(KL.filter(k => k[2] == 'b'))}`
            : kb(KL),
        how = f.how(q),
        pic = pics[S.b && ui.part == 'b' ? 1 : 0],
        li = f.lesson && root.knotBook ? root.knotBook.CH.findIndex(c => c.nav == f.lesson) : -1;
      const two = S.b
        ? `<div class="both2"><div class="seg">${[
            ['a', A.by[S.a.f].name],
            ['b', A.by[S.b.f].name],
          ]
            .map(([k, t]) => `<button type="button" data-l="part:${k}" aria-pressed="${ui.part == k}">${t}</button>`)
            .join(
              '',
            )}</div><button type="button" class="sq" data-l="single" aria-label="Remove the second pattern" title="Remove the second pattern">${svg('M6 6l12 12M18 6L6 18')}</button></div><div class="mixing">${seg('how', HOWS, S.how)}${slide('share', S.how == 'patches' ? 'Smaller' : S.how == 'halves' ? 'First' : 'Width', 0, 1, 0.01, S.share)}${S.how != 'border' ? slide('turn', 'Turn', 0, 180, 1, S.turn, '°') : ''}</div>`
        : '';
      const pic_ = f.photo && album.get(q.img),
        mine = f.photo
          ? `<div class="mine">${q.img == DEMO ? '<p>This is only an example. Any picture works: a photo, a drawing, a logo, a screenshot.</p>' : ''}<button type="button" class="${q.img == DEMO ? 'main' : ''}" data-l="photo">${q.img == DEMO ? 'Choose any picture' : 'Choose another picture'}</button>${pic_ && q.img != DEMO ? `<canvas id="found" width="600" height="400" aria-label="Your picture. Drag to choose the part that is used"></canvas>` : ''}${pic_ && pic_.repeat && q.k != 'found' ? '<button type="button" data-l="kind:found">This picture has a repeat of its own. Show it</button>' : ''}${q.k == 'found' && photo && photo.choices > 1 ? '<button type="button" data-l="other">Try another repeat</button>' : ''}<p class="note">${narrow.matches ? '' : 'You can also drop or paste a picture here. '}It stays on this device.</p></div>`
          : f.id == 'lock'
            ? `<div class="mine"><p class="lab">Make one from your own shape</p><div class="row"><button type="button" data-l="figure" aria-pressed="${ui.tool == 'figure'}">${ui.tool == 'figure' ? 'Drawing: go round the shape' : 'Draw one'}</button><button type="button" data-l="figphoto">From a picture</button><button type="button" data-l="anyfig">Any shape</button></div>${q.k == 'own' && q.fig && q.fig.img ? '<button type="button" data-l="figtrace">Go round it by hand</button>' : ''}${note ? `<p class="note" role="status">${esc(note)}</p>` : ''}<p class="lab">Change this one</p><div class="row"><button type="button" data-l="push" aria-pressed="${ui.tool == 'push'}">Push the edge</button><button type="button" data-l="mark" aria-pressed="${ui.tool == 'mark'}">Draw on it</button>${q.edge || (q.ink || []).length ? '<button type="button" data-l="unpush">Undo all changes</button>' : ''}</div>${tick('p.morph', 'Turn from plain tiles into figures across the page', q.p.morph)}</div>`
            : f.cutting || f.draws
              ? `<div class="mine">${f.draws ? handmade(q, f) : ''}${f.cutting ? `<div class="row"><button type="button" data-l="snip" aria-pressed="${ui.tool == 'snip'}"${pic?.spots ? '' : ' disabled'}>Scissors</button>${q.cuts ? '<button type="button" data-l="mend">Undo all cuts</button>' : ''}</div>${
                  !pic?.spots
                    ? `<p class="note">${f.draws ? 'Draw a line first. Then you can cut it.' : 'Take out Twist, Swell and Waves to cut this knot.'}</p>`
                    : ui.tool == 'snip'
                      ? '<p class="note">Tap a crossing to cut it. Tap again to join it the other way, and once more to close it. Or drag right across to part the two sides.</p>'
                      : ''
                }${q.cuts?.at.some(([x, y, s]) => pic?.spots?.some(z => hypot(z.p[0] - x, z.p[1] - y) < 1 && z.s != s)) ? '<p class="note" role="status">Some cuts were left out, because a piece would come loose.</p>' : ''}` : ''}</div>`
              : '',
        pen =
          f.id == 'wall' && q.p.set == 'mine'
            ? `<div class="pen"><p>Draw on the pattern. Every stroke is copied at once.</p>${dots('ink', inkOf())}${slide('pen', 'Pen', 2, 40, 1, penOf())}${(q.ink || []).length ? '<button type="button" data-l="wipe">Wipe the drawing</button>' : ''}</div>`
            : '';
      return `${chips(
        'fam',
        ORDER_.map(k => [k, A.by[k].name]),
        f.id,
        'fams',
      )}${two}${f.cutting || f.draws || f.id == 'lock' ? kinds + mine : mine + kinds}${f.id == 'wall' ? `<div><p class="lab">Figures</p>${chips('p.set', f.more[0].list, q.p.set)}</div>${pen}` : ''}<section class="told"><h2>How it is made</h2>${how.map(t => `<p>${esc(t)}</p>`).join('')}${pic && (f.relief || pic.rule?.length) ? `<button type="button" data-l="rule" aria-pressed="${ui.rule}">${(ui.rule ? 'Hide ' : 'Show ') + (pic.ruleName || 'the rule')}</button>` : ''}${pic && pic.facts && pic.facts.length ? `<dl>${pic.facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}${li >= 0 ? `<button type="button" class="ln" data-l="lesson:${li}">Read the lesson</button>` : ''}</section>${S.b ? '' : '<button type="button" data-l="mix">Mix in a second pattern</button>'}`;
    },
    shape() {
      const z = S.shape,
        g = ui.shapes,
        icon = (t, k, name) =>
          `<button type="button" data-l="${t}:${k}" aria-pressed="${z.t == t && z.k == k}"><canvas width="112" height="112" data-icon="${t}:${k}"></canvas>${name}</button>`;
      let b = '';
      if (g == 'page')
        b = `<div class="papers2">${PAGES.map(([k, t, w, h]) => `<button type="button" data-l="page:${k}" aria-pressed="${z.t == 'page' && z.r == k}"><i style="width:${round((w / max(w, h, 390)) * 43 * (max(w, h) > 800 ? 1.5 : 1))}px;height:${max(5, round((h / max(w, h, 390)) * 43 * (max(w, h) > 800 ? 1.5 : 1)))}px"></i>${t}</button>`).join('')}</div>`;
      else if (g == 'word')
        b = `<label class="tx"><span>Type a word in any script, or an emoji</span><textarea id="lword" rows="2" maxlength="60" placeholder="สวัสดี">${z.t == 'word' ? esc(z.s) : ''}</textarea></label><div id="faces" role="group" aria-label="Letters"></div>${z.t == 'word' ? slide('fat', 'Thicker', 0, 1, 0.01, z.fat || 0) : ''}`;
      else if (g == 'own') {
        const pic = album.get(now);
        b = `<div class="row"><button type="button" data-l="sketch" aria-pressed="${ui.tool == 'sketch' && !ui.trace}">${ui.tool == 'sketch' && !ui.trace ? 'Drawing: go round the shape' : 'Draw it here'}</button><button type="button" data-l="cutout">${pic ? 'Another picture' : 'From any picture'}</button></div>${
          pic
            ? `<p class="lab">Take from the picture</p>${chips(
                'cut',
                [
                  ['main', 'What stands out'],
                  ['dark', 'Dark parts'],
                  ['light', 'Light parts'],
                  ['trace', 'Go round it'],
                ],
                cutting.how,
              )}${/dark|light/.test(cutting.how) ? slide('much', 'How much', 0.05, 0.95, 0.01, cutting.much) : ''}`
            : ''
        }${z.t == 'own' ? '<button type="button" data-l="unown">Start the shape again</button>' : '<p class="note">A closed line becomes a shape. An open line becomes a wide band.</p>'}`;
      } else
        b = `<div class="icons">${(g == 'every' ? [...WO.PLAIN, ...ST.LIST.map(l => l[0]).filter(k => !WO.PLAIN.includes(k))].map(k => icon('stamp', k, ST.LIST.find(l => l[0] == k)[1])) : (g == 'world' ? WO.WORLD : WO.SILLY).map(w => icon('world', w[0], g == 'world' ? `<span>${w[1]}<small>${w[2]}</small></span>` : w[1]))).join('')}</div>`;
      return `${chips('shapes', SHAPES, g)}${note ? `<p class="note" role="status">${esc(note)}</p>` : ''}${b}${
        z.t != 'page' && A.leadsOf(P()).length > 1
          ? `<div><p class="lab">How the shape leads the pattern</p>${chips(
              'lead',
              A.leadsOf(P()).map(k => [k, LEADNAME[k]]),
              A.leadOf(P(), { lead: S.lead }),
            )}</div>`
          : ''
      }${z.t != 'page' ? slide('edge', 'Line round it', 0, 24, 1, S.edge) : ''}`;
    },
    play() {
      const q = P(),
        f = F(),
        set = SETS.find(s => s.id == ui.set),
        more = [
          ...f.more.filter(
            n =>
              n.k != 'set' &&
              n.k != 'morph' &&
              !n.shown &&
              !(f.photo && (n.k == 'own' || (n.k == 'draw' && q.k != 'squares') || q.k == 'found')),
          ),
        ],
        parts = f.sections?.(q),
        knobs = A.knobsOf(q),
        placed = parts?.flatMap(s => s[1]),
        c = S.col,
        dot = (v, i) =>
          `<label class="dot2" style="background:${PR.tint(v)}"><input type="color" value="${PR.tint(v)}" data-lc="${i}" aria-label="${i == 'gr' ? 'Ground' : 'Colour ' + (i + 1)}"></label>`;
      if (parts) more.unshift(...knobs.filter(n => !placed.includes(n.k) && n.k != 'alpha'));
      const trial = q.f === 'grow' && ['sun', 'petals'].includes(q.k) ? `
        <section id="seedTrial"><p>How many spokes do you expect?</p>
        <div class="trial">${Projects.angles.map(a => `<button type="button" data-l="angleTrial:${a}" aria-pressed="${a === q.p.angle}">${a}°</button>`).join('')}</div>
        <details><summary>Why does it repeat?</summary>
        <p id="angleRule">${trialLesson(q.p.angle)}</p>
        <p class="note">The golden angle is 180° × (3 − √5). Try its rounded value, 137.5°, and look for spirals.</p></details></section>` : '';
      return `${
        S.b
          ? `<div class="seg">${[
              ['a', A.by[S.a.f].name],
              ['b', A.by[S.b.f].name],
            ]
              .map(([k, t]) => `<button type="button" data-l="part:${k}" aria-pressed="${ui.part == k}">${t}</button>`)
              .join('')}</div>`
          : ''
      }${trial}${Projects.choices(S, A).length ? '<details id="variants"><summary>Try a variation</summary><p class="note">Compare with the current drawing. Pick one to apply it, then try Undo.</p><div></div></details>' : ''}${pictureControls(q)}<div class="knobs">${
        parts
          ? parts
              .map(([title, keys]) => [title, keys.map(k => knobs.find(n => n.k == k)).filter(Boolean)])
              .filter(s => s[1].length)
              .map(([title, L]) => `<section class="knobs"><h2>${title}</h2>${L.map(knob(q)).join('')}</section>`)
              .join('')
          : knobs.map(knob(q)).join('')
      }${f.ribbon ? slide('w', 'Ribbon', 14, 46, 1, S.w) + slide('air', 'Air at a crossing', 0, 16, 1, S.air) + slide('rim', 'Line beside the ribbon', 0, 14, 1, S.rim) + (pics.some(p => p.layers.some(l => l.plan || l.art)) ? tick('hollow', 'Hollow ribbon', S.hollow) : '') : ''}</div>${motion()}${bending(q)}<div class="row"><button type="button" class="main" data-l="surprise">Surprise me</button><button type="button" data-l="nudge">Shake this one</button></div>
${f.photo ? tick('p.own', "The picture's own colours", q.p.own) : f.tinted !== false && album.get(idNow()) && idNow() != DEMO && (q.tint || A.canTint(pics[S.b && ui.part == 'b' ? 1 : 0])) ? tick('tint', 'Paint it with your picture', !!q.tint) : ''}
<div class="mine2"><p class="lab">${(f.photo && q.p.own) || q.tint ? 'Ground' : 'Colours'}</p><div class="dots2">${dot(c.gr, 'gr')}${(f.photo && q.p.own) || q.tint ? '' : `<i></i>${c.mix.map(dot).join('')}${c.mix.length < 5 ? `<button type="button" data-l="addcol" aria-label="Add a colour">+</button>` : ''}${c.mix.length > 1 ? `<button type="button" data-l="turncol" aria-label="Change the order of the colours" title="Change the order">${svg('M7 7h10l-3-3M17 17H7l3 3')}</button>` : ''}`}</div></div><div class="row"><button type="button" data-l="colpic">Colours from a picture</button>${f.photo || f.tinted === false || q.tint || !A.canTint(pics[S.b && ui.part == 'b' ? 1 : 0]) || (album.get(idNow()) && idNow() != DEMO) ? '' : '<button type="button" data-l="tintpic">Paint it with a picture</button>'}</div>
${chips(
  'set',
  SETS.map(s => [s.id, s.name]),
  ui.set,
)}<div class="sets">${set.themes
        .map(
          (t, i) =>
            `<button type="button" data-l="wear:${i}" aria-pressed="${c.name == t.name}"><i style="background:${t.gr}">${[
              ...new Set(t.mix.map(PR.tint)),
            ]
              .slice(0, 4)
              .map(v => `<b style="background:${v}"></b>`)
              .join('')}</i>${t.name}${t.of ? `<small>${t.of}</small>` : ''}</button>`,
        )
        .join('')}</div>
${more.length ? `<details${ui.more ? ' open' : ''}><summary>More</summary><div>${more.map(n => knob(q)(n)).join('')}</div></details>` : ''}`;
    },
    take() {
      const tile = tileLayer(),
        flat = flatPlan(),
        cord = flat && root.Cord.tell({}, flat, cordOf()),
        embedded = pics.some(p => p.layers.some(l => l.stamp)),
        invalid = invalidDrawing(),
        unavailable = missingPhoto(),
        loading = unavailable && used().some(k => restoring.has(k)),
        B = (k, t, d, m) =>
          `<button type="button" data-l="save:${k}"${unavailable || (invalid && k != 'json') ? ' disabled' : ''}${m ? ' class="first"' : ''}><b>${t}</b><small>${d}</small></button>`;
      return `${loading ? '<p role="status">Loading picture…</p>' : unavailable ? '<p role="status">Picture unavailable. Choose a picture in Play before saving.</p>' : invalid ? '<p role="status">Cannot draw this pattern in the selected shape. Change the pattern or shape, or save a drawing file to try again later.</p>' : ''}<div class="files2">${B('png', 'Picture', 'PNG, for posts and print', 1)}${B('mp4', 'Video', isLong() ? 'MP4 or WebM, a walk along the print' : moves() ? 'MP4 or WebM, it moves in a loop' : 'MP4 or WebM, the pattern grows')}${embedded ? B('svg', 'SVG with embedded image', 'Contains pixels, not cut paths') : B('svg', 'Vector file', 'SVG, for Illustrator or a cutter')}${B('chart', 'Stitch chart', 'Cross-stitch, knitting, crochet or weaving')}</div>
${isLong() ? '' : `<section class="knobs"><h2>Ready to use</h2><div class="files2">${B('story', 'Story picture', 'PNG, 1080 by 1920')}${B('film', 'Story video', moves() ? 'It moves in a loop, 1080 by 1920' : 'It draws itself, 1080 by 1920')}${B('card', 'Postcard', 'PNG, 148 by 105 mm at 300 ppi')}${B('shirt', 'T-shirt print', 'PNG with no ground, up to 34 cm wide')}</div></section>`}
<details${ui.files ? ' open' : ''} id="lfiles"><summary>Other files and sizes</summary><div><div class="files2">${tile ? B('tile', 'Seamless tile', 'PNG that repeats without a seam') : ''}${B('gif', 'GIF', isLong() ? 'A walk along the print' : moves() ? 'It moves in a loop' : 'The pattern grows, up to 720 pixels')}${B('json', 'Drawing file', 'Open it here again and go on')}${flat ? B('anim', 'Animated SVG', 'The strands draw themselves, in a browser') : ''}${cord?.ok ? B('cord', 'Cord pattern', `PDF in true size, ${cord.size.map(v => round(v / 10)).join(' by ')} cm, with the length of each cord`) : ''}</div>${cord ? (cord.ok ? `<div><p class="lab">Width of the cord</p>${seg('mm', [3, 5, 8, 12].map(v => [v, v + ' mm']), cordOf())}</div>` : `<p class="note">Cord pattern: ${esc(cord.why)}</p>`) : ''}<div><p class="lab">Longest side, pixels</p>${seg(
        'px',
        [
          [720, isLong() ? '2160' : '720'],
          [1080, isLong() ? '3240' : '1080'],
          [2160, isLong() ? '6480' : '2160'],
          [4096, isLong() ? '12288' : '4096'],
        ],
        ui.px,
      )}<p class="note" id="printSize">PNG at 300 ppi · ${Projects.printSize(pngShot()).join(' × ')} mm</p></div>${R0.page ? '' : tick('clear', 'Transparent ground', ui.clear)}</div></details><div id="lres" aria-live="polite"></div><p class="note">Will you sell it, or print it? <button type="button" class="ln" data-l="rights">What you may draw</button></p>`;
    },
  };
  // the colours of a pen; all: a first one that takes them in turn
  const motion = () => {
    const L = ways();
    return L.length
      ? `<section class="knobs" id="motion"><h2>When it plays</h2>${L.length > 1 ? chips('way', L.map(w => (w[0] == 'live' ? ['live', A.by[S.a.f].live] : w)), L.some(w => w[0] == S.way) ? S.way : 'grow') : ''}${seg('pace', PACES, pace())}</section>`
      : '';
  };
  const dots = (act, now, all) => {
    const pal = A.palette(look).slice(1),
      dot = (i, c, t) =>
        `<button type="button" data-l="${act}:${i}" aria-label="${t}" aria-pressed="${now == i}" style="background:${c}"></button>`;
    return `<div class="dots2">${all ? dot(0, `conic-gradient(${[...pal, pal[0]].join()})`, 'All colours') : ''}${pal.map((c, i) => dot(i + 1, c, `Colour ${i + 1}`)).join('')}</div>`;
  };
  const handmade = (q, f) => {
    // the tools for a line drawn by hand
    const on = ui.tool == 'draw';
    return `<div class="row"><button type="button" class="${on ? '' : 'main'}" data-l="draw" aria-pressed="${on}">${on ? 'Drawing' : 'Draw'}</button><button type="button" data-l="rub" aria-pressed="${ui.tool == 'rub'}"${R0.page || q.ink?.length ? '' : ' disabled'}>Rub out</button><button type="button" data-l="empty">Start empty</button></div>${
      on
        ? `<div class="pen">${chips('brush', f.BRUSHES, brushOf())}${dots('dye', dyeOf(), true)}</div>`
        : ''
    }`;
  };
  let drawnFor = '';
  function steps() {
    $('lwhere').textContent = A.by[S.a.f].name;
    $('lsteps').innerHTML = STEPS.map(
      ([k, t], i) =>
        `<button type="button" data-l="step:${k}"${ui.step == k ? ' aria-current="step"' : ''}><i>${i + 1}</i>${t}</button>`,
    ).join('');
  }
  function dock() {
    const box = $('lopts'),
      same = drawnFor == ui.step + ui.shapes,
      trialOpen = same && box.querySelector('#seedTrial details')?.open,
      y = box.scrollTop,
      xs = [...box.querySelectorAll('.chips,.kinds,.icons,.sets')].map(e => [e.className, e.scrollLeft]),
      had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset : null,
      res = $('lres'),
      kept = res && ui.step == 'take' ? [...res.childNodes] : [];
    // Read the old scroll positions before invalidating layout with the nav.
    if (!same && y) box.scrollTop = 0;
    steps();
    cropPointer = null;
    box.innerHTML = VIEW[ui.step]();
    if (ui.step === 'play' && P().f === 'stereo') {
      for (const button of box.querySelectorAll('button[data-l^="p.tex:"]')) {
        button.parentNode.classList.add('textureStrip');
        const sample = A.by.stereo.swatch(button.dataset.l.split(':')[1], [S.col.gr, ...S.col.mix]);
        if (sample) button.prepend(sample);
      }
      box.querySelector('.textureStrip')?.previousElementSibling.insertAdjacentHTML(
        'beforeend',
        ' · <button type="button" class="ln" data-l="shuffleTexture">Shuffle</button>',
      );
    }
    if (trialOpen) box.querySelector('#seedTrial details')?.setAttribute('open', '');
    drawnFor = ui.step + ui.shapes;
    box.dataset.on = ui.step;
    if (same) {
      if (y) box.scrollTop = y;
      for (const [c, x] of xs) {
        const e = [...box.querySelectorAll('.chips,.kinds,.icons,.sets')].find(e => e.className == c);
        if (e) e.scrollLeft = x;
      }
    }
    if (kept.length) $('lres').append(...kept);
    for (const e of box.querySelectorAll('.chips,.kinds')) {
      const p = e.querySelector('[aria-pressed=true]');
      if (p && (p.offsetLeft < e.scrollLeft || p.offsetLeft + p.offsetWidth > e.scrollLeft + e.clientWidth))
        e.scrollLeft = p.offsetLeft - e.clientWidth / 2 + p.offsetWidth / 2;
    }
    if (had) {
      const k = had.l ? `[data-l="${CSS.escape(had.l)}"]` : had.ln ? `[data-ln="${CSS.escape(had.ln)}"]` : '';
      const e = k && box.querySelector(k);
      if (e) e.focus({ preventScroll: true });
    }
    $('lcv').style.cursor = ui.tool ? 'crosshair' : 'grab';
    $('lhint').classList.toggle('low', !!gripOf()); // the two dots of a stereogram are at the top
    $('lhint').textContent =
      ui.tool == 'ink'
        ? 'Draw here. The stroke is copied everywhere.'
        : /sketch|figure/.test(ui.tool)
          ? ui.trace
            ? 'Go round the part you want.'
            : 'Draw the outline of your shape.'
          : ui.tool == 'push'
            ? 'Drag an edge. Its partner moves too.'
            : ui.tool == 'mark'
              ? 'Draw on one. All of them get it.'
              : ui.tool == 'snip'
                ? 'Tap a crossing, or drag across.'
                : ui.tool == 'rub'
                  ? 'Tap the line or the part to remove.'
                  : ui.tool == 'draw'
                    ? P().f != 'free' || F().strands(brushOf())
                      ? 'Draw a line.'
                      : 'Go round the space to fill.'
                    : gripOf();
    small();
    found();
    faces();
    $('lplay').disabled = !!(pics[0] && !pics[0].layers.length);
  }
  let thumbnails;
  function stopSmall() {
    thumbnails?.variations?.replaceChildren();
    thumbnails?.worker?.terminate();
    thumbnails?.abort?.();
    thumbnails = null;
  }
  function small() {
    // the little pictures, a few at a time
    stopSmall();
    const task = {},
      stale = () => thumbnails !== task,
      L = [...$('lopts').querySelectorAll('canvas[data-pic]')],
      I = [...$('lopts').querySelectorAll('canvas[data-icon]')];
    thumbnails = task;
    for (const c of I) {
      const [t, k] = c.dataset.icon.split(':'),
        x = c.getContext('2d');
      x.translate(56, 56);
      x.fillStyle = x.strokeStyle = '#f3e7c9';
      t == 'world' ? WO.draw(x, WO.all.find(w => w.k == k).ops, 96) : poly(x, [stampOf(k)], 48 / 290);
    }
    const q = P(),
      l = A.lookOf(S.col, S.w, S.rim, S.air, S.hollow),
      pal = A.palette(l),
      lazy = interactive && (canWork || q.f === 'words');
    async function some() {
      try {
        for (const c of L) {
          if (stale()) return;
          const image = await sample(q.f, c.dataset.pic, l, pal, c.width, lazy ? { task, stale } : null);
          if (stale()) return;
          c.getContext('2d').drawImage(image, 0, 0);
          await pauseWork();
        }
      } finally {
        task.worker?.terminate();
        if (!stale()) thumbnails = null;
      }
    }
    setTimeout(some, 0);
  }
  let kept_ = null;
  const little = new Map(),
    LR = G.page(118, 118),
    LARGE = G.page(300, 300); // for what is drawn on the page itself and not laid out to fit it
  function sample(f, k, l, pal, n, lazy) {
    const me = P(),
      id = [
        f,
        k,
        JSON.stringify(l.st),
        n,
        f == 'mine' ? me.img + me.p.own : k == 'own' ? figKey(me.fig || kept_ || {}) : '',
      ].join('|');
    if (little.has(id)) return little.get(id);
    const q = A.start(f, k);
    if (f == 'mine') {
      q.img = me.img;
      q.p.own = me.p.own;
      if (k == 'found') {
        const r = album.get(me.img);
        q.unit = me.unit || (r && r.repeat && FI.clean(r.repeat));
      }
    }
    if (k == 'own') q.fig = me.fig || kept_;
    const c = canvas(n, n),
      p = q.p;
    for (const [m, v] of Object.entries(
      {
        wall: { size: 118 },
        classic: { size: q.p.size * 0.92 },
        star: { size: 32 },
        knot: { size: 46 },
        braid: { size: 28, rows: 2 },
        border: { rows: 2 },
        line: { fine: max(2, q.p.fine - 2) },
        quasi: { size: q.p.size * 0.85 },
        nature: { size: q.p.size * 0.8 },
        grow: { size: q.p.size * 0.62 },
        panel: { rows: 7, wide: 7 },
        art: { size: q.p.size * 0.5 },
        lock: { size: /^net/.test(k) ? 58 : 84, gap: 0.5 },
        morph: {
          size: 34,
          path: k == 'four' ? ['squares', 'fish', 'scales', 'hexes'] : ['squares', 'fish', 'hexes'],
          rows: 3,
          gap: 0.6,
        },
        stereo: { rep: 6, grain: 6, help: false },
        words: { rows: 5, rep: 1, txt: 'YES NO' },
        mine: Repeats.byName[k] ? { size: 150 } : k == 'found' ? { size: 80 } : { size: max(6, q.p.size * 0.6) },
        grid: { size: f == 'grid' && Motifs.read(k).net ? 9 : 190 / max(1, (Motifs.read(k) || { w: 20 }).w), gap: 3 },
      }[f] || {},
    ))
      p[m] = v;
    if (f == 'grid' && !Motifs.read(k).net) {
      p.size = min(12, 205 / max(Motifs.read(k).w, Motifs.read(k).h));
      p.gap = 14;
    }
    // dots this small all look alike: light the relief itself
    if (f == 'stereo') return drawRelief(A.by.stereo.parts.scene(q, LR, LR.box, 0), c, id);
    const style = { ...l, quick: true };
    if (lazy && heavy(q, LR)) {
      return makePart(lazy.task, { q, R: LR, l: style, pal }, lazy.stale).then(g => {
        if (!lazy.stale()) return drawSample(g, c, id, pal);
      });
    }
    return drawSample(A.make(q, f == 'free' ? LARGE : LR, style), c, id, pal);
  }
  function drawRelief(depth, c, id, b = [-118, -118, 118, 118]) {
    const n = c.width,
      m = c.height,
      s = (b[2] - b[0]) / n,
      e_ = max(1, round(n / 120)), // a wider step on a large one, or every little crease would shine
      x = c.getContext('2d'),
      I = x.createImageData(n, m),
      at = (i, j) => depth(b[0] + (i + 0.5) * s, b[1] + (j + 0.5) * s);
    for (let j = 0, e = 0; j < m; j++)
      for (let i = 0; i < n; i++, e += 4) {
        const slope = ((at(i + e_, j + e_) - at(i - e_, j - e_)) * n) / 16 / e_,
          v = max(0, min(1, 0.22 + 0.5 * at(i, j) + max(-0.4, min(0.4, slope))));
        [11, 46, 52].forEach((dark, k) => (I.data[e + k] = dark + v * ([243, 231, 201][k] - dark)));
        I.data[e + 3] = 255;
      }
    x.putImageData(I, 0, 0);
    if (id) little.set(id, c);
    return c;
  }
  function drawSample(g, c, id, pal) {
    const { f, k, p } = g.part,
      n = c.width,
      x = c.getContext('2d');
    g.pal = pal;
    g.ground = pal[0];
    const own_ = A.inks(g);
    if (own_) g.pal = own_;
    if (f == 'grid' && !Motifs.read(k).net) {
      const m = Motifs.read(k);
      g.layers[0].turn = 0;
      x.setTransform(
        n / 236,
        0,
        0,
        n / 236,
        n / 2 - (((m.w * p.size) / 2) * n) / 236,
        n / 2 - (((m.h * p.size) / 2) * n) / 236,
      );
      x.fillStyle = S.col.gr;
      x.fillRect(-300, -300, 700, 700);
      for (const r of A.runs(g.layers[0].items, true)) A.lay(x, r, pal, true);
    } else {
      const R = f == 'free' ? LARGE : LR,
        z = n / (R.box[2] - R.box[0]);
      x.setTransform(z, 0, 0, z, n / 2, n / 2);
      x.fillStyle = S.col.gr;
      x.fillRect(R.box[0], R.box[1], R.box[2] - R.box[0], R.box[3] - R.box[1]);
      A.paint(x, [g], { u: 1, lend: (w, h) => canvas(w, h), edge: 0, R });
    }
    little.set(id, c);
    if (little.size > (limited ? 64 : mobile ? 112 : 220)) little.delete(little.keys().next().value);
    return c;
  }
  function found() {
    // the chosen picture, small, with the part that is used
    const c = $('found'),
      q = P(),
      pic = album.get(q.img);
    if (!c || !pic) return;
    const g = pic.canvas,
      k = 600 / g.width;
    c.height = round(min(600, g.height * k));
    const z = min(600 / g.width, c.height / g.height),
      x = c.getContext('2d'),
      ox = (600 - g.width * z) / 2;
    x.fillStyle = '#061f24';
    x.fillRect(0, 0, 600, c.height);
    x.drawImage(g, ox, 0, g.width * z, g.height * z);
    const p = pics[S.b && ui.part == 'b' ? 1 : 0];
    c.style.touchAction = 'none';
    if (q.k == 'found') {
      if (!photo || photo.id != q.img || !photo.net) return;
      const { a, b } = photo.net,
        w = photo.im.width,
        h = photo.im.height,
        f = (g.width * z) / w,
        o = [w / 2 - (a[0] + b[0]) / 2, h / 2 - (a[1] + b[1]) / 2];
      x.translate(ox, 0);
      x.scale(f, f);
      x.lineWidth = 1;
      x.strokeStyle = '#ffffffa0';
      x.beginPath();
      for (let i = -14; i <= 14; i++)
        for (const [e, r] of [
          [a, b],
          [b, a],
        ]) {
          x.moveTo(o[0] + i * e[0] - 14 * r[0], o[1] + i * e[1] - 14 * r[1]);
          x.lineTo(o[0] + i * e[0] + 14 * r[0], o[1] + i * e[1] + 14 * r[1]);
        }
      x.stroke();
      x.lineWidth = 2.6;
      x.strokeStyle = '#ff5a3c';
      x.beginPath();
      x.moveTo(...o);
      x.lineTo(o[0] + a[0], o[1] + a[1]);
      x.lineTo(o[0] + a[0] + b[0], o[1] + a[1] + b[1]);
      x.lineTo(o[0] + b[0], o[1] + b[1]);
      x.closePath();
      x.stroke();
      return;
    }
    if (!p || !p.frame) return;
    const f = (g.width * z) / pic.read.w,
      [b, L] = p.frame,
      T = L || [
        [b[0], b[1]],
        [b[2], b[1]],
        [b[2], b[3]],
        [b[0], b[3]],
      ];
    x.save();
    x.translate(ox, 0);
    x.beginPath();
    x.rect(0, 0, g.width * z, g.height * z);
    T.forEach((v, i) => (i ? x.lineTo(v[0] * f, v[1] * f) : x.moveTo(v[0] * f, v[1] * f)));
    x.closePath();
    x.fillStyle = '#061f24a8';
    x.fill('evenodd');
    x.beginPath();
    T.forEach((v, i) => (i ? x.lineTo(v[0] * f, v[1] * f) : x.moveTo(v[0] * f, v[1] * f)));
    x.closePath();
    x.lineWidth = 5;
    x.lineJoin = 'round';
    x.strokeStyle = '#ff5a3c';
    x.stroke();
    x.restore();
    c.dataset.map = JSON.stringify({
      ox,
      f,
      w: pic.read.w,
      h: pic.read.h,
      hw: (b[2] - b[0]) / 2,
      hh: (b[3] - b[1]) / 2,
    });
  }
  const dragFrame = (e, end) => {
    const c = $('found'),
      q = P();
    if (!c || !c.dataset.map || q.k == 'found') return;
    const m = JSON.parse(c.dataset.map),
      r = c.getBoundingClientRect(),
      k = 600 / r.width,
      u = ((e.clientX - r.left) * k - m.ox) / m.f,
      v = ((e.clientY - r.top) * k) / m.f,
      one = (p, w, h) => (w / 2 - h < 1 ? 0 : clamp(round(((p - w / 2) / (w / 2 - h)) * 100) / 100, -1, 1));
    q.p.x = one(u, m.w, m.hw);
    q.p.y = one(v, m.h, m.hh);
    grow = 1;
    if (end) change();
    else {
      live();
      setTimeout(found, 40);
    }
  };
  let cropPointer = null;
  $('lopts').addEventListener('pointerdown', e => {
    if (e.target.id != 'found' || cropPointer !== null || !e.target.dataset.map) return;
    e.preventDefault();
    e.target.setPointerCapture(e.pointerId);
    cropPointer = e.pointerId;
    dragFrame(e);
  });
  $('lopts').addEventListener('pointermove', e => {
    if (e.target.id == 'found' && cropPointer === e.pointerId) dragFrame(e);
  });
  $('lopts').addEventListener('pointerup', e => {
    if (e.target.id == 'found' && cropPointer === e.pointerId) {
      cropPointer = null;
      dragFrame(e, true);
    }
  });

  $('lopts').addEventListener('pointercancel', e => {
    if (cropPointer !== e.pointerId) return;
    cropPointer = null;
    change(); // keep the last preview as one undoable edit
  });

  /* ---------- what the buttons do ---------- */
  const brushOf = () => ui.brush || 'n4',
    dyeOf = () => ui.dye || 0,
    inkOf = () => ui.ink || 1,
    penOf = () => ui.pen || 9,
    tool = t => {
      ui.tool = t;
      stroke = null;
    };
  const keepSize = (q, was) => {
    for (const k of ['turn']) if (was && k in was.p && k in q.p && was.f == q.f) q.p[k] = was.p[k];
    return q;
  };
  const stagesOf = q => A.by[q.f].knobs.find(n => n.path),
    stageOf = k => (k == 'new' ? { k, n: 1 + floor(Math.random() * 9999) } : k),
    newRoad = (n, m) => {
      const L = [],
        ks = n.path.map(o => o[0]).filter(k => k != 'own');
      while (L.length < m) {
        const plain = L.length % 2 == 0,
          k = pick(ks.filter((_, i) => i < 9 == plain));
        if (!L.includes(k)) L.push(k);
      }
      return L.map(stageOf);
    },
    here = q => min(ui.stage || 0, q.p.path.length - 1),
    setStage = (k, v) => {
      // one thing about the stage that is being changed
      const q = P(),
        M = A.by[q.f],
        i = here(q),
        z = { ...M.full(q.p.path[i]) };
      if (k == 'col') {
        if (v) z.col = colsOf(setOf(v));
        else delete z.col;
      } else z[k] = v;
      q.p.path[i] = M.cleanStage(z) || q.p.path[i];
    };
  const toStage = () => {
    // on a long print, go to the part that is being changed
    const q = P();
    if (!isLong() || ui.whole || !stagesOf(q)) return;
    const L = q.p.path.map(x => A.by[q.f].full(x).len || 1),
      i = here(q),
      all = L.reduce((a, b) => a + b, 0);
    let t = (L.slice(0, i).reduce((a, b) => a + b, 0) + L[i] / 2) / all;
    if (q.k == 'back') t = (t * all) / (2 * all - L[L.length - 1]);
    const b = R0.box,
      lies = b[2] - b[0] > b[3] - b[1],
      size = lies ? b[2] - b[0] : b[3] - b[1];
    walk = null;
    Object.assign(V, stroll(0));
    const run = size * V.k + 28 - (lies ? W : H);
    Object.assign(V, stroll(clamp((t * size * V.k + 14 - (lies ? W : H) / 2) / run, 0, 1)));
    snug = false;
    ask();
  };
  const DO = {
    angleTrial(value) {
      if (!Projects.angles.includes(+value)) return;
      P().p.angle = +value;
      change();
      $('seedTrial')?.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    },
    stage(i) {
      ui.stage = +i;
      ui.ownstage = false;
      dock();
      toStage();
    },
    stageset(k) {
      const q = P(),
        M = A.by[q.f],
        i = here(q),
        old = M.full(q.p.path[i]);
      if (k == 'own' && !kept_ && !old.fig) {
        ui.ownstage = true;
        dock();
        return;
      }
      ui.ownstage = false;
      const z = { ...old, ...M.full(stageOf(k)) };
      if (k == 'own') z.fig = old.fig || kept_;
      q.p.path[i] = M.cleanStage(z) || stageOf('squares');
      change();
    },
    stageadd() {
      const q = P(),
        n = stagesOf(q),
        L = q.p.path;
      L.push(newRoad(n, 2)[L.length % 2]);
      ui.stage = L.length - 1;
      change();
    },
    stagecopy() {
      const q = P(),
        i = here(q);
      q.p.path.splice(i + 1, 0, JSON.parse(JSON.stringify(q.p.path[i])));
      ui.stage = i + 1;
      change();
    },
    stagego(d) {
      const L = P().p.path,
        i = here(P()),
        j = clamp(i + +d, 0, L.length - 1);
      [L[i], L[j]] = [L[j], L[i]];
      ui.stage = j;
      change();
    },
    stageflip() {
      P().p.path.reverse();
      ui.stage = P().p.path.length - 1 - here(P());
      change();
    },
    allsets() {
      ui.allsets = true;
      dock();
    },
    browseTextures() {
      const first = $('lopts').querySelector('button[data-l="p.tex:kittens"]');
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: 'center', inline: 'center' });
    },
    shuffleTexture() {
      const q = P();
      if (q.f !== 'stereo') return;
      const textures = A.by.stereo.more.find(n => n.k === 'tex').list;
      q.p.tex = pick(textures.filter(([id]) => id !== q.p.tex && id !== 'pic' && A.by.stereo.more.find(n => n.k === 'tex').can(q, id)))[0];
      change();
    },
    lightArt() {
      root.Forbidden.reveal(P(), album, true);
    },
    relief() {
      root.Forbidden.reveal(P(), album);
    },
    texturepic() {
      asking = 'texture';
      $('lphoto').click();
    },
    model() {
      if (!modelFile) {
        modelFile = document.createElement('input');
        modelFile.type = 'file';
        modelFile.id = 'model';
        modelFile.accept = '.obj,model/obj,text/plain';
        modelFile.hidden = true;
        modelFile.onchange = () => {
          const f = modelFile.files[0];
          modelFile.value = '';
          takeModel(f);
        };
        document.body.append(modelFile);
      }
      modelFile.click();
    },
    ideapic() {
      asking = 'idea';
      $('lphoto').click();
    },
    figshape() {
      figureFrom(R0.rings.slice().sort((a, b) => abs(G.areaOf(b)) - abs(G.areaOf(a)))[0]);
    },
    stagedel() {
      const L = P().p.path;
      L.splice(min(ui.stage || 0, L.length - 1), 1);
      ui.stage = max(0, min(ui.stage || 0, L.length - 1));
      change();
    },
    stagemix() {
      const q = P();
      q.p.path = newRoad(stagesOf(q), max(3, q.p.path.length));
      ui.stage = 0;
      change({ grow: true });
    },
    unbend() {
      delete P().fx;
      change();
    },
    step(k) {
      if (ui.step == 'take' && k != 'take') clearExport();
      settle();
      ui.step = k;
      if (k != 'shape' && ui.tool == 'sketch') fit();
      if (k != 'shape') {
        if (ui.tool == 'sketch') ui.trace = '';
      }
      if ((k != 'shape' && ui.tool == 'sketch') || (k != 'pattern' && /ink|figure|push|mark|snip|draw|rub/.test(ui.tool))) {
        if (ui.tool == 'figure') ui.trace = '';
        tool('');
      }
      if (k == 'pattern' && P().f == 'wall' && P().p.set == 'mine') tool('ink');
      note = '';
      dock();
      ask();
    },
    fam(k) {
      const old = visit.get(k),
        q = old ? copy(old.q) : keepSize(begin_(k)),
        s = copy(S),
        b = S.b && ui.part == 'b',
        f = A.by[k],
        z = f.first || (f.page && { t: 'page', r: f.page });
      if (!b && s.shape.t == 'page' && (z || isLong())) {
        s.shape = z ? { ...z } : { t: 'page', r: '1:1' };
        snug = true;
        ui.shapes = s.shape.t == 'stamp' ? 'every' : 'page';
      }
      ui.stage = 0;
      ui.whole = false;
      if (b) s.b = q;
      else s.a = q;
      turnTo(s, old);
      tool(k == 'wall' && q.p.set == 'mine' ? 'ink' : '');
      ui.trace = '';
      note = '';
      change({ grow: true });
    },
    kind(k) {
      if (k == 'found' && !P().unit) {
        seek(0);
        return;
      }
      const was = P(),
        old = visit.get(was.f + ':' + k),
        q = keepSize(A.start(was.f, k), was);
      note = '';
      ui.trace = '';
      tool('');
      if (was.fig) kept_ = was.fig;
      if (was.tint) q.tint = was.tint;
      if (A.by[was.f].idea && was.img) q.img = was.img;
      if (was.f === 'stereo' && was.texture) q.texture = was.texture;
      if (was.f === 'stereo' && was.mesh) q.mesh = was.mesh;
      if (was.fx) q.fx = was.fx;
      if (A.by[was.f].idea) {
        const first = A.by[was.f].apart && A.start(was.f, was.k).p; // a control that was not touched starts where the new kind has it
        q.p = { ...q.p, ...(first ? Object.fromEntries(Object.entries(was.p).filter(([n, v]) => v !== first[n])) : was.p) };
        q.seed = was.seed;
        if (k == 'photo' && !q.img) {
          if (was.f !== 'stereo' && idNow() && idNow() != DEMO) q.img = idNow();
          else setTimeout(() => (ui.step == 'pattern' ? DO.step('play') : 0), 0);
        }
        const pf = A.by[was.f].pageFor;
        if (pf && S.shape.t == 'page' && pf(k) != pf(was.k)) {
          S.shape = { t: 'page', r: pf(k) };
          snug = true;
        }
      }
      if (was.f == 'mine') {
        q.img = was.img;
        if (was.unit) q.unit = was.unit;
        q.p.own = k == 'line' ? false : was.k == 'line' ? true : was.p.own;
        q.p.x = was.p.x;
        q.p.y = was.p.y;
      }
      if (was.f == 'lock') {
        for (const n of ['size', 'turn', 'gap', 'morph']) q.p[n] = was.p[n];
        if (k == 'own') q.fig = was.fig || kept_;
        if (old) {
          for (const n of ['edge', 'ink']) if (old.q[n]) q[n] = copy(old.q[n]);
          q.p.bend = old.q.p.bend;
        }
      }
      if (was.f == 'wall') {
        q.p = { ...was.p };
        q.ink = was.ink;
        q.seed = was.seed;
      }
      turnTo(S.b && ui.part == 'b' ? { ...S, b: q } : { ...S, a: q }, old);
      change({ grow: true });
    },
    part(k) {
      ui.part = k;
      tool('');
      dock();
      ask();
    },
    mix() {
      ui.trace = '';
      tool('');
      const f = pick(['wall', 'classic', 'nature', 'quasi', 'star'].filter(f => f != S.a.f));
      S.b = A.start(f, FIRST[f]);
      ui.part = 'b';
      change({ grow: true });
    },
    single() {
      turnTo({ ...S, b: null });
      ui.part = 'a';
      change();
    },
    how(k) {
      S.how = k;
      change();
    },
    rule() {
      ui.rule = !ui.rule;
      dock();
      ask();
    },
    lesson(i) {
      root.knotBook.open(+i);
    },
    rights() {
      root.knotBook.open(root.knotBook.CH.findIndex(c => c.nav == 'What you may draw'));
    },
    shapes(k) {
      ui.shapes = k;
      tool('');
      note = '';
      if (k == 'word' && S.shape.t != 'word') {
        reshape(copy(visit.get('word')?.z || { t: 'word', s: 'สวัสดี', face: 'bold', fat: 0.05 }));
        return;
      }
      const old = visit.get('own');
      if (k == 'own' && S.shape.t != 'own' && old) {
        reshape(copy(old.z), old);
        return;
      }
      if (k == 'own' && S.shape.t != 'own') tool('sketch');
      dock();
      ask();
    },
    page(k) {
      reshape({ t: 'page', r: k });
    },
    stamp(k) {
      reshape({ t: 'stamp', k });
    },
    world(k) {
      reshape({ t: 'world', k });
    },
    face(k) {
      if (S.shape.t == 'word') reshape({ ...S.shape, face: k });
    },
    sketch() {
      tool(ui.tool == 'sketch' ? '' : 'sketch');
      if (!ui.tool) fit();
      dock();
      ask();
    },
    unown() {
      visit.delete('own');
      S.shape = { t: 'page', r: '1:1' };
      tool('sketch');
      snug = true;
      change();
    },
    cutout() {
      asking = 'shape';
      $('lphoto').click();
    },
    photo() {
      asking = 'pattern';
      $('lphoto').click();
    },
    other() {
      if (photo) seek((photo.nth + 1) % photo.choices);
    },
    cut(k) {
      carve(k);
    },
    colpic() {
      if (album.get(idNow()) && idNow() != DEMO && !P().tint && DO.lastcol != idNow()) {
        DO.lastcol = idNow();
        fromPicture(idNow());
        return;
      }
      asking = 'colour';
      $('lphoto').click();
    },
    tintpic() {
      asking = 'tint';
      $('lphoto').click();
    },
    figure() {
      ui.trace = '';
      note = '';
      tool(ui.tool == 'figure' ? '' : 'figure');
      if (ui.tool) fit();
      dock();
      ask();
    },
    figphoto() {
      asking = 'figure';
      $('lphoto').click();
    },
    figtrace() {
      now = P().fig.img;
      ui.trace = now;
      tool('figure');
      fit();
      dock();
      ask();
    },
    anyfig() {
      figureFrom(anyShape());
    },
    push() {
      const q = P();
      tool(ui.tool == 'push' ? '' : 'push');
      if (ui.tool && (q.p.bend < 1 || q.p.morph)) {
        q.p.bend = 1;
        q.p.morph = false;
        change();
      }
      dock();
      ask();
    },
    mark() {
      const q = P();
      tool(ui.tool == 'mark' ? '' : 'mark');
      if (ui.tool && (q.p.bend < 1 || q.p.morph)) {
        q.p.bend = 1;
        q.p.morph = false;
        change();
      }
      dock();
      ask();
    },
    snip() {
      tool(ui.tool == 'snip' ? '' : 'snip');
      dock();
      ask();
    },
    mend() {
      delete P().cuts;
      forget(P());
      change();
    },
    draw() {
      tool(ui.tool == 'draw' ? '' : 'draw');
      dock();
      ask();
    },
    rub() {
      tool(ui.tool == 'rub' ? '' : 'rub');
      dock();
      ask();
    },
    brush(k) {
      ui.brush = k;
      dock();
    },
    dye(k) {
      ui.dye = +k;
      dock();
    },
    empty() {
      const s = copy(S),
        q = S.b && ui.part == 'b' ? s.b : s.a;
      q.ink = [];
      delete q.cuts;
      forget(q);
      turnTo(s); // what was drawn stays on the shelf
      tool('draw');
      change();
    },
    unpush() {
      const q = P();
      delete q.edge;
      delete q.ink;
      forget(q);
      change();
    },
    ink(k) {
      ui.ink = +k;
      dock();
    },
    wipe() {
      P().ink = [];
      forget(P());
      change();
    },
    set(k) {
      ui.set = k;
      dock();
    },
    wear(i) {
      const t = SETS.find(s => s.id == ui.set).themes[+i];
      S.col = dress(t);
      const q = P();
      if (q.f == 'mine') q.p.own = false;
      delete q.tint;
      change();
    },
    addcol() {
      const have = S.col.mix.map(PR.tint),
        L = ['three', 'near', 'opposite'].flatMap(r => CO.partners(have[0], r, S.col.gr)).map(PR.tint);
      S.col.mix.push(L.find(c => have.every(h => CO.apart(h, c) > 0.12)) || CO.seen('#8fb6f2', S.col.gr));
      S.col.name = '';
      change();
    },
    turncol() {
      S.col.mix.push(S.col.mix.shift());
      change();
    },
    px(v) {
      clearExport();
      ui.px = +v;
      ui.files = true;
      dock();
    },
    mm(v) {
      clearExport();
      ui.mm = +v;
      ui.files = true;
      dock();
    },
    save(k) {
      return save(k);
    },
    way(k) {
      S.way = k;
      change();
      if (!calm) $('lplay').click();
    },
    pace(v) {
      S.pace = +v;
      change();
      if (!calm) $('lplay').click();
    },
    lead(k) {
      S.lead = k;
      change({ grow: true });
    },
    surprise() {
      if (typing) settle();
      wild();
    },
    nudge() {
      const before = S;
      S = copy(S);
      const q = P(),
        f = F(),
        r = (a, b, s) => clamp(round((a + (b - a) * Math.random()) / s) * s, a, b),
        pull = (d, a, b) => d + (Math.random() + Math.random() - 1) * (b - a) * 0.55;
      if (f.id !== 'stereo' && !(f.draws && q.ink) && f.kinds.length && Math.random() < 0.6) {
        const z = A.start(f.id, pick(f.kinds)[0]);
        if (f.id == 'wall') {
          z.p.set = q.p.set;
          z.ink = q.ink;
        }
        if ((z.k == 'own' && !q.fig) || z.k == 'found') {
          z.k = q.k;
        }
        if (f.photo) {
          z.p.own = q.p.own;
        }
        if (z.k != q.k) {
          delete q.edge;
          if (f.id == 'lock') delete q.ink;
        }
        if (q.fig) kept_ = q.fig;
        Object.assign(q, z);
      }
      if (f.photo && q.k != 'found' && Math.random() < 0.5) {
        q.p.x = round((Math.random() * 1.6 - 0.8) * 100) / 100;
        q.p.y = round((Math.random() * 1.6 - 0.8) * 100) / 100;
      }
      if (f.id == 'lock') q.p.morph = Math.random() < 0.16;
      for (const n of A.knobsOf(q))
        if (n.k != 'turn' || Math.random() < 0.25)
          if (n.path) {
            if (Math.random() < 0.7) q.p[n.k] = newRoad(n, clamp(q.p[n.k].length, 2, 6));
          } else if (n.text || n.k == 'move' || (q.f === 'stereo' && /^(see|cross|help)$/.test(n.k))) {
            /* words, movement and the way of looking stay as they are */
          } else if (q.f === 'stereo' && (n.k === 'alpha' || n.k === 'channel')) {
            // Keep the chosen depth source and its visibility.
          } else if (/^(lag|turns|rag|amp|light|warm|about|nod)$/.test(n.k)) {
            if (Math.random() < 0.35)
              q.p[n.k] = clamp(round((n.a + Math.random() * (n.b - n.a)) / n.step) * n.step, n.a, n.b);
          } else if (n.ck) q.p[n.k] = Math.random() < 0.3;
          else if (n.list) {
            if ((n.k != 'tex' || q.p.tex != 'pic') && q.p[n.k] != 'file')
              q.p[n.k] = pick(n.list.filter(l => l[0] != 'pic' && l[0] != 'file' && (!n.can || n.can(q, l[0]))))[0];
          } else if (n.k == 'bend') q.p.bend = Math.random() < 0.8 ? 1 : 0.6;
          else if (n.k == 'free') q.p.free = Math.random() < 0.7 ? 0 : 1;
          else if (n.k == 'deep') q.p.deep = 0.5 + 0.4 * Math.random();
          else
            q.p[n.k] =
              n.step >= 1 && n.b - n.a < 14
                ? r(n.a, n.b, n.step)
                : clamp(round(pull(q.p[n.k], n.a, n.b) / n.step) * n.step, n.a, n.b);
      q.seed = 1 + floor(Math.random() * 9999);
      if (f.id == 'wall' && q.p.set != 'mine' && Math.random() < 0.5)
        q.p.set = pick(['leaves', 'commas', 'angles', 'moons']);
      const T = ui.set == 'feast' ? SETS[5].themes : [...SETS[0].themes, ...SETS[1].themes, ...SETS[2].themes];
      let t;
      do t = pick(T);
      while (t.name == S.col.name);
      if ((!f.photo && !q.tint) || Math.random() < 0.3) {
        S.col = dress(t);
        if (f.photo) q.p.own = false;
      } else if (f.photo && q.k != 'line') q.p.own = true;
      const shaken = S;
      S = before;
      turnTo(shaken);
      change({ grow: true });
    },
  };
  const seenLately = [],
    WORDS = [
      'wow',
      'hello',
      'ว้าว',
      'รัก',
      'ฮ่าๆ',
      'hola',
      'やあ',
      '안녕',
      'yes!',
      'oops',
      '♥',
      '?!',
      '&',
      'สวัสดี',
      'boo',
      '42',
      'zzz',
      'meow',
      'เฮ้ย',
      'привет',
    ],
    RECIPES = [
      s => {
        const F = A.by.morph;
        if (!F) return '';
        s.a = A.start(
          'morph',
          pick(['well', 'ring', 'rows', 'road', 'back', 'round', 'slant', 'four', 'shape', 'shape']),
        );
        s.a.p.path = newRoad(F.knobs[0], 2 + floor(Math.random() * 3));
        if (Math.random() < 0.3) s.a.p.lag = Math.random() < 0.5 ? -0.8 : 0.8;
        if (Math.random() < 0.3) s.a.p.rag = 0.7;
        if (s.a.k == 'slant') s.a.p.ang = 15 * floor(Math.random() * 24);
        if (s.a.k == 'shape') {
          s.a.p.path = s.a.p.path.slice(0, 2);
          return 'shape';
        }
        s.shape = { t: 'page', r: F.pageFor(s.a.k) };
        return 'kept';
      },
      s => {
        if (!A.by.words) return '';
        s.a = A.start('words', pick(A.by.words.kinds)[0]);
        Object.assign(s.a.p, {
          txt: pick([
            'DAY NIGHT',
            'SUN MOON',
            'LOVE HOPE JOY',
            'FIRE WATER',
            'กลางวัน กลางคืน',
            'ฟ้า ดิน น้ำ',
            'CAT DOG',
            'YES NO',
            'BIRD FISH',
          ]),
          rows: 6 + floor(Math.random() * 8),
          rep: 1 + floor(Math.random() * 3),
          fill: 0.2 + Math.random() * 0.6,
          face: pick(['bold', 'mitr', 'bai']),
        });
        return s.a.k == 'ring' ? '' : 'shape';
      },
      s => {
        if (!A.by.stereo) return '';
        s.a = A.start('stereo', pick(['puff', 'flat', 'steps', 'waves', 'bowl', 'thing', 'thing']));
        const f = n => A.by.stereo.more.find(m => m.k == n).list.map(l => l[0]);
        s.a.p.tex = pick(f('tex').filter(k => k != 'pic' && k != 'txt'));
        s.a.p.back = Math.random() < 0.5 ? 'flat' : pick(f('back'));
        s.a.p.mini = pick(f('mini'));
        s.a.p.cloth = pick(f('cloth'));
        s.a.p.thing = pick(A.by.stereo.extra.thing[0].list.filter(l => l[0] != 'file'))[0];
        return 'shape';
      },
      ...[0, 1, 2].map(() => s => {
        // an ordinary pattern, bent
        const f = pick(['wall', 'classic', 'quasi', 'art', 'grid', 'nature', 'lock']);
        s.a = A.start(f, pick(A.by[f].kinds.filter(k => k[0] != 'own'))[0]);
        const x = BD.start(),
          one = pick(['twist', 'swell', 'wave', 'hand', 'loose', 'fade']);
        x[one] =
          BD.KNOBS.find(n => n.k == one).a < 0
            ? pick([-1, 1]) * (0.4 + 0.6 * Math.random())
            : 0.3 + 0.6 * Math.random();
        if (Math.random() < 0.4) x.by = pick(['across', 'rings', 'mix']);
        if (Math.random() < 0.2) x.open = 0.5;
        s.a.fx = x;
        return 'any';
      }),
      // ways to be surprised; each gets the page as it is and may change anything
      s => {
        s.a = A.start('art', 'waves');
        s.a.p.size = 14 + 12 * Math.random();
        s.lead = 'rise';
        return 'shape';
      },
      s => {
        s.a = A.start('classic', pick(['gingham', 'hound', 'argyle', 'plaid']));
        s.lead = 'rise';
        return 'shape';
      },
      s => {
        s.a = A.start('lock', pick(A.by.lock.kinds.filter(k => !/own|net/.test(k[0])))[0]);
        s.a.p.way = 1 + floor(Math.random() * 4);
        s.a.p.morph = Math.random() < 0.5;
        return s.a.p.morph ? 'page' : 'any';
      },
      s => {
        s.a = A.start('knot', pick(['free', 'tri', 'dia']));
        s.a.p.gaps = pick([0, 0, 30, 70]);
        s.a.p.single = Math.random() < 0.3;
        return 'shape';
      },
      s => {
        s.a = A.start('panel', pick(['17', '1', '6']));
        return 'shape';
      },
      s => {
        s.a = A.start('number', pick(['torus', 'liss', 'cheb']));
        s.a.p.a = 2 + floor(Math.random() * 5);
        s.a.p.b = 3 + floor(Math.random() * 8);
        s.a.p.n = 1 + floor(Math.random() * 5);
        return 'any';
      },
      s => {
        s.a = A.start('border', String(floor(Math.random() * 7)));
        s.a.p.v = 1 + floor(Math.random() * 8);
        s.a.p.rows = pick([2, 4, 8]);
        return 'shape';
      },
      s => {
        s.a = A.start('grow', pick(['vine', 'sun', 'petals', 'veins', 'scroll']));
        return 'any';
      },
      s => {
        s.a = A.start('nature', pick(A.by.nature.kinds)[0]);
        s.b = A.start(pick(['classic', 'wall', 'star']), '');
        s.b.k = FIRST[s.b.f];
        s.b = A.start(s.b.f, s.b.k);
        s.how = pick(['border', 'patches', 'halves']);
        s.share = 0.2 + 0.5 * Math.random();
        s.turn = pick([0, 30, 45, 90]);
        return 'any';
      },
      s => {
        s.a = A.start('art', pick(A.by.art.kinds)[0]);
        return 'any';
      },
      s => {
        s.a = A.start('quasi', pick(A.by.quasi.kinds)[0]);
        return 'any';
      },
      s => {
        s.a = A.start('wall', pick(A.by.wall.kinds)[0]);
        s.a.p.set = pick(['leaves', 'commas', 'angles', 'moons']);
        s.a.p.room = Math.random();
        s.lead = pick(['fit', 'follow']);
        return 'any';
      },
      s => {
        s.a = A.start('line', pick(A.by.line.kinds)[0]);
        s.a.p.shade = Math.random() < 0.5;
        return 'any';
      },
      s => {
        s.a = A.start('grid', pick(A.by.grid.kinds)[0]);
        return 'any';
      },
      s => {
        s.a = A.start('braid', pick(A.by.braid.kinds)[0]);
        s.a.p.n = 2 + 2 * floor(Math.random() * 3);
        return 'shape';
      },
      s => {
        const L = A.FAM.filter(f => f.idea);
        if (!L.length) return '';
        const f = pick(L);
        s.a = A.start(f.id, (pick(f.kinds) || [''])[0]);
        return 'any';
      },
      s => {
        const id = idNow() || example();
        s.a = A.start('mine', pick(A.by.mine.kinds.filter(k => k[0] != 'found'))[0]);
        s.a.img = id;
        return 'any';
      },
      s => {
        const id = idNow();
        if (!id || id == DEMO) return '';
        s.a = A.start(pick(['quasi', 'grow', 'nature']), '');
        s.a = A.start(s.a.f, { quasi: 'penrose', grow: 'sun', nature: 'cells' }[s.a.f]);
        s.a.tint = id;
        s.a.p.size *= 0.6;
        return 'any';
      },
    ];
  function wild() {
    // a jump to somewhere else. A word or a shape of one's own stays; everything else may change
    if (home.id || handOf(S).length) tuck(); // a drawing on the shelf, or made by hand, stays there as it is now
    const mineShape = S.shape.t == 'own' || (S.shape.t == 'word' && !WORDS.includes(S.shape.s)),
      was = JSON.parse(JSON.stringify(S));
    let best = null;
    const began = performance.now();
    for (let t = 0; t < 5 && (!best || performance.now() - began < 450); t++) {
      let r;
      do r = floor(Math.random() * RECIPES.length);
      while (seenLately.includes(r));
      const s = JSON.parse(JSON.stringify(was));
      s.b = null;
      s.lead = '';
      const where = RECIPES[r](s);
      if (!where) continue;
      s.a.seed = 1 + floor(Math.random() * 9999);
      if (s.b) s.b.seed = 1 + floor(Math.random() * 9999);
      for (const n of A.knobsOf(s.a))
        if (
          /^(size|w|t|even|leaf|order|room|curl|arms|sides|cuts|long|big|pull|slant|soft|square|body|high|core)$/.test(
            n.k,
          ) &&
          Math.random() < 0.6
        )
          s.a.p[n.k] = clamp(
            round((n.d + (Math.random() + Math.random() - 1) * (n.b - n.a) * 0.7) / n.step) * n.step,
            n.a,
            n.b,
          );
      if (where == 'kept' && !mineShape) {
        /* the recipe chose the page */
      } else if (mineShape) {
        s.shape = JSON.parse(JSON.stringify(was.shape));
        if (s.shape.t == 'word' && Math.random() < 0.7) s.shape.face = pick(Letters.forText(s.shape.s))[0];
      } else if (where == 'page' || (where == 'any' && Math.random() < 0.35))
        s.shape = { t: 'page', r: pick(['1:1', '1:1', '4:5', '16:9']) };
      else {
        const z = Math.random();
        if (z < 0.42) {
          const w = pick(WORDS);
          s.shape = { t: 'word', s: w, face: pick(Letters.forText(w))[0], fat: 0.05 + 0.15 * Math.random() };
        } else if (z < 0.8) s.shape = { t: 'world', k: pick(WO.all).k };
        else s.shape = { t: 'stamp', k: pick(ST.LIST)[0] };
      }
      let c;
      do c = pick([...SETS[0].themes, ...SETS[1].themes, ...SETS[2].themes, ...SETS[3].themes]);
      while (c.name == was.col.name);
      s.col = dress(c);
      s.edge = pick([0, 4, 7, 12]);
      s.w = 22 + floor(Math.random() * 24);
      S = s;
      ui.part = 'a';
      quick = true;
      build();
      const n = 48,
        k = canvas(n, n),
        b = R0.box,
        z = n / max(b[2] - b[0], b[3] - b[1]);
      picture(k.getContext('2d'), n, n, z, n / 2 - ((b[0] + b[2]) / 2) * z, n / 2 - ((b[1] + b[3]) / 2) * z, {
        u: 1,
        bg: S.col.gr,
        n: 'file',
      });
      const D = k.getContext('2d').getImageData(0, 0, n, n).data,
        H = {};
      for (let i = 0; i < D.length; i += 4) {
        const q = ((D[i] >> 5) << 6) | ((D[i + 1] >> 5) << 3) | (D[i + 2] >> 5);
        H[q] = (H[q] || 0) + 1;
      }
      let e = 0;
      for (const v of Object.values(H)) e -= (v / (n * n)) * Math.log2(v / (n * n));
      if (!best || e > best.e) best = { e, s, r };
      if (e > 1.7) break;
    } // richness: how many bits the colours of a small copy need
    if (!best) {
      S = was;
      return;
    }
    S = best.s;
    if (home.id) home = { id: 0 }; // and the surprise becomes another one
    seenLately.push(best.r);
    if (seenLately.length > 9) seenLately.shift();
    kept_ = null;
    ui.trace = '';
    tool('');
    note = '';
    snug = true;
    ui.shapes = shapeTab(S.shape);
    change({ grow: true });
  }
  const reshape = (z, from) => {
      if (z.t == 'own' && !from) S.shape = z;
      else turnTo({ ...S, shape: z }, from);
      snug = true;
      tool('');
      note = '';
      if (z.t != 'page' && S.a.f == 'number' && S.a.p.n < 3) S.a.p.n = 3;
      change({ grow: true });
    },
    setP = (k, v) => {
      const q = P();
      if (k == 'p.set') {
        q.p.set = v;
        tool(v == 'mine' ? 'ink' : '');
        if (v == 'mine' && !(q.ink || []).length) q.ink = starter(q);
      } else if (q.f !== 'stereo' && k == 'p.tex' && v == 'pic' && !album.get(q.img)) {
        q.p.tex = v;
        if (idNow() && idNow() != DEMO) q.img = idNow();
        else DO.ideapic();
      } else if (k.startsWith('st.')) setStage(k.slice(3), v);
      else if (k.startsWith('fx.')) putFx(k.slice(3), v);
      else q.p[k.slice(2)] = v;
    },
    putFx = (k, v) => {
      const q = P();
      q.fx = { ...(q.fx || BD.start()), [k]: v };
      if (BD.idle(q.fx)) delete q.fx;
    },
    starter = q => {
      const s = q.p.size,
        r = (P, c, w) => ({ c, w, pts: P.map(([x, y]) => [round(x * s * 10) / 10, round(y * s * 10) / 10]) });
      return [
        r(
          [
            [0.1, 0.12],
            [0.16, 0.22],
            [0.26, 0.27],
            [0.36, 0.22],
          ],
          1,
          7,
        ),
        r(
          [
            [0.36, 0.22],
            [0.38, 0.22],
          ],
          2,
          13,
        ),
      ];
    };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-l]');
    if (!b || !open_ || b.disabled) return;
    const i = b.dataset.l.indexOf(':'),
      k = i < 0 ? b.dataset.l : b.dataset.l.slice(0, i),
      v = i < 0 ? '' : b.dataset.l.slice(i + 1);
    if (k === 'p.tex' && v === 'pic' && P().f === 'stereo' && !album.has(P().texture)) {
      DO.texturepic();
      return;
    }
    if (k === 'p.thing' && v === 'file' && !album.has(P().mesh)) {
      DO.model();
      return;
    }
    if (/^(p|fx|st)\./.test(k)) {
      setP(k, v);
      change();
    } else DO[k](v);
    if (/^(st\.|stage)/.test(k)) toStage();
  });
  const put = (k, v) => {
    if (k.startsWith('p.')) P().p[k.slice(2)] = v;
    else if (k.startsWith('fx.')) putFx(k.slice(3), v);
    else if (k.startsWith('st.')) setStage(k.slice(3), v);
    else if (k == 'pen') ui.pen = v;
    else if (k == 'much') cutting.much = v;
    else if (k == 'fat') {
      S.shape.fat = v;
    } else S[k] = v;
  };
  $('lopts').addEventListener('input', e => {
    const d = e.target.dataset,
      t = e.target;
    if (d.ln) {
      const v = +t.value,
        o = t.nextElementSibling;
      o.textContent = shown(v) + o.dataset.u;
      put(d.ln, v);
      if (d.ln === 'p.angle' && $('angleRule')) {
        $('angleRule').textContent = trialLesson(v);
        for (const b of $('seedTrial').querySelectorAll('button'))
          b.setAttribute('aria-pressed', b.dataset.l === 'angleTrial:' + v);
      }
      if (d.ln == 'much') {
        clearTimeout(DO.wait);
        DO.wait = setTimeout(() => carve(cutting.how), 160);
        return;
      }
      if (d.ln != 'pen') {
        grow = 1;
        live();
      }
    } else if (d.lc) {
      const v = t.value;
      t.parentNode.style.background = v;
      if (d.lc == 'gr') S.col.gr = v;
      else S.col.mix[+d.lc] = v;
      S.col.name = '';
      S.col.edge = '';
      grow = 1;
      live();
    } else if (d.lx) {
      if (t.value.trim()) {
        P().p[d.lx.slice(2)] = t.value;
        grow = 1;
        clearTimeout(letterTimer);
        letterTimer = setTimeout(finishLetters, 300);
      }
    } else if (t.id == 'lword') {
      if (!e.isComposing) typed(t.value);
    }
  });
  $('lopts').addEventListener('compositionend', e => {
    if (e.target.id == 'lword') typed(e.target.value);
  });
  $('lopts').addEventListener('focusout', e => {
    const t = e.target;
    if (t.id == 'lword') {
      if (!t.value.trim() && S.shape.t == 'word') t.value = S.shape.s;
      settle();
    } else if (t.dataset.lx) {
      if (!t.value.trim()) t.value = P().p[t.dataset.lx.slice(2)];
      finishLetters();
    }
  });
  $('lopts').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.ln) {
      put(d.ln, +e.target.value);
      if (d.ln != 'pen' && d.ln != 'much') change();
    } else if (d.lc) change();
    else if (d.lk) {
      if (d.lk == 'clear') {
        clearExport();
        ui.clear = e.target.checked;
      } else if (d.lk == 'tint') {
        if (e.target.checked) P().tint = idNow();
        else {
          now = now || P().tint;
          delete P().tint;
        }
        change({ grow: true });
      } else {
        P().p[d.lk.slice(2)] = e.target.checked;
        change();
      }
    }
  });
  $('lopts').addEventListener(
    'toggle',
    e => {
      if (e.target.id == 'variants') {
        const box = e.target.querySelector('div');
        if (!e.target.open && thumbnails?.variations === box) stopSmall();
        if (e.target.open && !box.childElementCount) {
          stopSmall();
          const task = thumbnails = { variations: box }, stale = () => thumbnails !== task;
          const make = (q, R, l, pal) => canWork && heavy(q, R)
            ? makePart(task, { q, R, l, pal }, stale)
            : A.make(q, R, l);
          root.Gallery.ready = root.Gallery.previewChoices(box, R0, Projects.choices(S, A), next => {
            S = next;
            change();
          }, lend('variations'), make, S, pics[0]).then(() => {
            // Keep completed cards for reopening. Discard interrupted queues.
            task.variations = null;
          }).finally(() => {
            if (!stale()) stopSmall();
          });
        }
      } else if (e.target.id == 'lfiles') ui.files = e.target.open;
      else if (e.target.id == 'lbend') ui.bend = e.target.open;
      else if (e.target.localName == 'details') ui.more = e.target.open;
    },
    true,
  );
  $('lhome').onclick = () => shut();
  $('lundo').onclick = () => step(-1);
  $('lredo').onclick = () => step(1);
  const strollTime = () => {
    const b = R0.box,
      q = max((b[2] - b[0]) / (b[3] - b[1]), (b[3] - b[1]) / (b[2] - b[0]));
    return clamp(4 + 1.7 * q, 8, 30);
  };
  $('lplay').onclick = () => {
    if (isLong() && !typing) {
      walk = walk ? null : { t0: performance.now(), long: strollTime() * 1000 };
      if (walk) ui.whole = false;
      grow = 1;
      ask();
      return;
    }
    if (moves() && !typing) {
      if (alive) build();
      else alive = { t0: performance.now() };
      grow = 1;
      ask();
      return;
    }
    grow = 0;
    growFor = pace() * 700;
    t0 = performance.now();
    ask();
  };
  $('ldice').onclick = () => DO.surprise();
  $('lsave').onclick = () => DO.step('take');
  $('lfit').onclick = () => {
    if (isLong() && snug && !walk) ui.whole = !ui.whole;
    walk = null;
    fit();
    ask();
  };

  /* ---------- pictures: any file that the browser can open, dropped, pasted or chosen ---------- */
  const PH = Picture,
    TL = Tiles,
    album = A.album;
  if (A.by.words)
    A.by.words.again = () => {
      // a typeface has arrived
      for (const [key, pic] of made) if (pic.part?.f == 'words') made.delete(key);
      if (!open_ || (S.a.f != 'words' && S.b?.f != 'words')) return;
      clearExport();
      if (interactive) return change({ refresh: !active, previous: active?.previous });
      // Refresh the picture without replacing the active text field or committing a partial edit.
      build();
      ask();
    };
  let asking = 'pattern',
    cutting = { how: 'main', much: 0.45 },
    now = ''; // now: the picture that was opened last
  const DEMO = 'demo',
    idNow = () => now || (S && (P().img || (P().fig && P().fig.img))) || '',
    shrink = (s, w, h, n, W0 = 0) => {
      const k = min(1, n / max(w, h));
      let W1 = max(1, round(w * k)),
        H1 = max(1, round(h * k)),
        c = s,
        cw = w,
        ch = h;
      while (cw > 2 * W1 && ch > 2 * H1) {
        const t = canvas(max(W1, ceil(cw / 2)), max(H1, ceil(ch / 2)));
        t.getContext('2d').drawImage(c, 0, 0, cw, ch, 0, 0, t.width, t.height);
        c = t;
        cw = t.width;
        ch = t.height;
      }
      const o = canvas(W1, H1),
        x = o.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, cw, ch, 0, 0, W1, H1);
      return o;
    };
  function enter(src, w, h, id) {
    // a picture joins the album: large for painting, small for reading
    const c = shrink(src, w, h, 1500),
      s = shrink(c, c.width, c.height, 420),
      im = s.getContext('2d').getImageData(0, 0, s.width, s.height),
      k = id || 'p' + Date.now().toString(36) + floor(Math.random() * 1296).toString(36),
      read = PH.read({ data: im.data, width: im.width, height: im.height, id: k }),
      clear = read.clear || read.F[3].some(a => a < 1),
      t = shrink(c, c.width, c.height, 900);
    album.set(k, {
      read,
      canvas: c,
      im,
      url: clear ? t.toDataURL('image/webp', 0.86) : t.toDataURL('image/jpeg', 0.82),
    });
    if (clear && !album.get(k).url.startsWith('data:image/webp')) album.get(k).url = t.toDataURL('image/png');
    return keep(null, k);
  }
  function keep(one, k = 'p' + Date.now().toString(36) + floor(Math.random() * 1296).toString(36)) {
    // the album holds a few things: one that is not in use makes room
    if (one) album.set(k, one);
    if (album.size > 9)
      for (const o of album.keys())
        if (o != k && o != DEMO && !used().includes(o)) {
          album.delete(o);
          break;
        }
    return k;
  }
  const used = () =>
    S
      ? [S.a, S.b, ...[...visit.values()].map(v => v.q)]
          .filter(Boolean)
          .flatMap(q => [q.img, q.texture, q.mesh, q.tint, q.fig && q.fig.img])
          .filter(Boolean)
      : [];
  async function decode(b) {
    // a drawing (SVG) and some photos open only as an image element
    try {
      const m = await createImageBitmap(b);
      if (m.width && m.height) return { s: m, w: m.width, h: m.height };
    } catch (e) {
      /* try the other door */
    }
    const u = URL.createObjectURL(b);
    try {
      const i = new Image();
      i.decoding = 'async';
      await new Promise((r, no) => {
        i.onload = r;
        i.onerror = no;
        i.src = u;
      });
      let w = i.naturalWidth,
        h = i.naturalHeight;
      if (!w || !h) {
        w = 900;
        h = 900;
      }
      if (/svg/.test(b.type)) {
        const k = 1200 / max(w, h);
        w = max(1, round(w * k));
        h = max(1, round(h * k));
      }
      const c = canvas(w, h);
      c.getContext('2d').drawImage(i, 0, 0, w, h);
      return { s: c, w, h };
    } finally {
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    }
  }
  const complain = t => {
    $('lerr').hidden = false;
    $('lerr').textContent = t;
    clearTimeout(DO.err);
    DO.err = setTimeout(() => ($('lerr').hidden = true), 8000);
  };
  let opening = 0;
  async function take(b, what = 'pattern') {
    // b: a file; what: what the picture is for
    if (!b) return '';
    if (/\.obj$/i.test(b.name || '')) return takeModel(b);
    if (!open_) {
      present(fresh('mine'), 0);
      what = 'pattern';
    }
    const request = ++opening,
      target = P(),
      kind = (b.type || '') + ' ' + (b.name || '');
    let m;
    $('lerr').hidden = false;
    $('lerr').textContent = 'Opening the picture';
    try {
      m = await decode(b);
    } catch (e) {
      if (request != opening || !open_) return '';
      if (P() != target) {
        if ($('lerr').textContent == 'Opening the picture') $('lerr').hidden = true;
        return '';
      }
      complain(
        /hei[cf]/i.test(kind)
          ? 'This browser cannot open HEIC photos. Take a screenshot of the photo, or save it as a JPEG, and choose that.'
          : /pdf|video|zip|text|json/i.test(kind)
            ? 'That file is not a picture. Choose a photo, a drawing or a screenshot.'
            : 'This browser cannot open that file. Save it as a JPEG or a PNG and choose it again.',
      );
      return '';
    }
    if (request != opening || !open_ || P() != target) {
      if (request == opening && $('lerr').textContent == 'Opening the picture') $('lerr').hidden = true;
      m.s.close?.();
      return '';
    }
    $('lerr').hidden = true;
    clearTimeout(DO.err);
    now = enter(m.s, m.w, m.h);
    if (m.s.close) m.s.close();
    useIt(what);
    return now;
  }
  let modelFile = null;
  async function takeModel(b) {
    // a solid thing from a file, to be hidden in depth
    if (!b) return '';
    const request = ++opening;
    let mesh;
    try {
      if (b.size > 4e7) throw Error('too large');
      mesh = Solids.obj(await b.text());
    } catch (e) {
      complain(
        e.message == 'too large'
          ? 'That model is larger than 40 MB. Make it smaller in the program it comes from.'
          : 'That file has no faces that can be read. Save the model as a plain OBJ file.',
      );
      return '';
    }
    if (request != opening) return '';
    $('lerr').hidden = true;
    const id = keep({ mesh, url: Solids.pack(mesh) });
    if (!open_) present(fresh('stereo', 'thing'), 0);
    else if (P().f != 'stereo') turnTo({ ...S, [S.b && ui.part == 'b' ? 'b' : 'a']: A.start('stereo', 'thing') });
    else if (P().k != 'thing') DO.kind('thing');
    const q = P();
    q.mesh = id;
    q.p.thing = 'file';
    change({ grow: true });
    return id;
  }
  function useIt(what) {
    const id = now,
      q = P();
    if (what == 'shape') {
      carve(cutting.how == 'trace' ? 'main' : cutting.how);
      return;
    }
    if (what == 'colour') {
      fromPicture(id);
      return;
    }
    if (what == 'tint') {
      q.tint = id;
      change({ grow: true });
      return;
    }
    if (what === 'texture' && q.f === 'stereo') {
      q.texture = id;
      q.p.tex = 'pic';
      change({ grow: true });
      return;
    }
    if (what == 'idea') {
      // Older drawings could share one photo between depth and texture.
      if (q.f === 'stereo' && q.p.tex === 'pic' && !q.texture && q.img) q.texture = q.img;
      q.img = id;
      change({ grow: true });
      return;
    }
    if (what == 'figure') {
      cutFigure();
      return;
    }
    const mine = q.f == 'mine' ? q : A.start('mine', 'dots');
    if (mine != q) turnTo(S.b && ui.part == 'b' ? { ...S, b: mine } : { ...S, a: mine });
    mine.img = id;
    delete mine.unit;
    mine.p.x = mine.p.y = 0;
    if (mine.k == 'found') {
      const z = A.start('mine', 'dots');
      mine.k = z.k;
      mine.p = z.p;
    }
    photo = null;
    change({ grow: true });
    later(id);
  }
  function later(id) {
    setTimeout(() => {
      if (!open_ || idNow() != id) return;
      const pic = album.get(id);
      if (!pic || pic.repeat !== undefined) return;
      try {
        const u = lookFor(pic, 0);
        pic.repeat = !u.why && u.fit > 0.42 && u.match > 0.3 ? u : null;
      } catch (e) {
        pic.repeat = null;
      }
      if (pic.repeat && ui.step == 'pattern') dock();
    }, 500);
  }
  function lookFor(pic, nth) {
    if (!pic.small) {
      const c = shrink(pic.canvas, pic.canvas.width, pic.canvas.height, 260);
      pic.small = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    }
    return FI.find(pic.small, nth);
  }
  async function seek(nth) {
    // the repeat that a cloth or a wallpaper has by itself
    const q = P(),
      id = q.img || now,
      pic = album.get(id);
    if (!pic) return;
    $('lerr').hidden = false;
    $('lerr').textContent = 'Looking for the repeat';
    await new Promise(r => setTimeout(r, 40));
    if (!open_ || P() != q || (q.img || now) != id) {
      if ($('lerr').textContent == 'Looking for the repeat') $('lerr').hidden = true;
      return;
    }
    let u;
    try {
      u = nth || !pic.repeat ? lookFor(pic, nth) : pic.repeat;
    } catch (e) {
      console.error(e);
      u = { why: 'That picture could not be read.' };
    }
    if (u.why) {
      complain('This picture does not repeat by itself. Every other way works with it.');
      return;
    }
    $('lerr').hidden = true;
    photo = { id, nth, choices: u.choices, net: u.net, im: pic.small };
    const t = A.start('mine', 'found');
    if (S.b && ui.part == 'b') S.b = t;
    else S.a = t;
    t.img = id;
    t.unit = FI.clean(u);
    t.p.few = FI.many(t.unit);
    change({ grow: true });
  }
  function fromPicture(id) {
    const C = PH.colours(album.get(id).read, 7),
      gr = C.hex[0],
      mix = [];
    for (const c of C.hex.slice(1))
      if (mix.length < 5 && CO.apart(c, gr) > 0.12 && mix.every(m => CO.apart(m, c) > 0.09)) mix.push(c);
    if (!mix.length) mix.push(CO.seen('#c0392b', gr));
    S.col = { gr, mix, edge: '', name: '' };
    const q = P();
    if (q.f == 'mine') q.p.own = false;
    delete q.tint;
    change();
  }
  function example() {
    // something to look at before a picture is chosen: a small landscape, drawn here
    if (album.has(DEMO)) return DEMO;
    const c = canvas(900, 900),
      x = c.getContext('2d'),
      g = x.createLinearGradient(0, 0, 0, 620);
    g.addColorStop(0, '#2b4c7e');
    g.addColorStop(0.55, '#e88a5a');
    g.addColorStop(1, '#ffd9a0');
    x.fillStyle = g;
    x.fillRect(0, 0, 900, 900);
    x.fillStyle = '#fff3c4';
    x.beginPath();
    x.arc(600, 400, 105, 0, TAU);
    x.fill();
    for (const [y, h, f, c1, p] of [
      [540, 95, 1.3, '#7d4f73', 0],
      [640, 75, 2.1, '#43446b', 1],
      [740, 50, 1.6, '#1f3a4d', 2.4],
    ]) {
      x.fillStyle = c1;
      x.beginPath();
      x.moveTo(0, 900);
      for (let i = 0; i <= 90; i++)
        x.lineTo(i * 10, y - h * Math.sin((i / 90) * f * Math.PI + p) - h * 0.35 * Math.sin(i / 9 + p));
      x.lineTo(900, 900);
      x.fill();
    }
    x.fillStyle = '#12232e';
    x.fillRect(196, 390, 26, 420);
    for (let i = 0; i < 9; i++) {
      const a = (-Math.PI * (i + 0.1)) / 8.2;
      x.beginPath();
      x.ellipse(209 + 105 * Math.cos(a), 385 + 74 * Math.sin(a) + 18, 122, 24, a, 0, TAU);
      x.fill();
    }
    x.strokeStyle = '#f8ead0';
    x.lineWidth = 9;
    x.lineCap = 'round';
    for (const [u, v, k] of [
      [430, 190, 1],
      [520, 240, 0.7],
      [360, 270, 0.6],
    ]) {
      x.beginPath();
      x.arc(u - 24 * k, v, 25 * k, Math.PI * 1.1, Math.PI * 1.95);
      x.arc(u + 24 * k, v, 25 * k, Math.PI * 1.05, Math.PI * 1.9);
      x.stroke();
    }
    return enter(c, 900, 900, DEMO);
  }
  const restoring = new Map();
  function revive(src) {
    for (const [k, u] of Object.entries(src)) {
      if (album.has(k) || restoring.has(k)) continue;
      restoring.set(k, u);
      (async () => {
        if (u.startsWith(Solids.HEAD)) album.set(k, { mesh: Solids.unpack(u), url: u });
        else {
          const t = atob(u.slice(u.indexOf(',') + 1)),
            B = new Uint8Array(t.length);
          for (let i = 0; i < t.length; i++) B[i] = t.charCodeAt(i);
          const m = await decode(new Blob([B], { type: u.slice(5, u.indexOf(';')) }));
          enter(m.s, m.w, m.h, k);
        }
        restoring.delete(k);
        if (open_ && used().includes(k)) {
          made.clear();
          little.clear();
          change();
        }
      })().catch(e => {
        restoring.delete(k);
        if (open_ && used().includes(k)) dock();
        console.warn(e);
      });
    }
  }
  const packed = s => {
    const o = JSON.parse(JSON.stringify(s)),
      src = {};
    for (const q of [o.a, o.b])
      if (q)
        for (const k of [q.img, q.texture, q.mesh, q.tint, q.fig && q.fig.img])
          if (k && k != DEMO && (album.has(k) || restoring.has(k))) src[k] = album.get(k)?.url || restoring.get(k);
    if (Object.keys(src).length) o.src = src;
    return o;
  };

  /* ---------- a shape or a figure out of a picture ---------- */
  const boxOf_ = L => G.boxOf(L),
    setIn = (L, n) => {
      const b = boxOf_(L),
        k = min(1.5, n / max(b[2] - b[0], b[3] - b[1])),
        c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      return L.map(P => P.map(p => [round((p[0] - c[0]) * k * 10) / 10, round((p[1] - c[1]) * k * 10) / 10]));
    };
  function standsOut(pic) {
    // the thing that differs from the rim of the picture, as outlines in the picture's own points; null when nothing does
    const R = pic.read,
      w = R.w,
      h = R.h,
      n = w * h,
      D = new Float32Array(n),
      A_ = new Uint8Array(n),
      F = R.F;
    if (R.clear) for (let i = 0; i < n; i++) A_[i] = 255 * F[3][i];
    else {
      const rim = [];
      for (let x = 0; x < w; x += 2) rim.push(x, (h - 1) * w + x);
      for (let y = 0; y < h; y += 2) rim.push(y * w, y * w + w - 1);
      const C = [];
      for (const i of rim) {
        const p = [F[0][i], F[1][i], F[2][i]];
        let b = null,
          e = 0.012;
        for (const c of C) {
          const d = (p[0] - c.m[0]) ** 2 + 2.5 * ((p[1] - c.m[1]) ** 2 + (p[2] - c.m[2]) ** 2);
          if (d < e) {
            e = d;
            b = c;
          }
        }
        if (b) {
          b.n++;
          for (let k = 0; k < 3; k++) b.m[k] += (p[k] - b.m[k]) / b.n;
        } else C.push({ m: p, n: 1 });
      }
      const B = C.filter(c => c.n > rim.length * 0.05).slice(0, 7);
      if (!B.length) return null;
      let top = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const p = R.at(x + 0.5, y + 0.5, 1.4);
          let e = 9;
          for (const c of B) e = min(e, (p[0] - c.m[0]) ** 2 + 2.5 * ((p[1] - c.m[1]) ** 2 + (p[2] - c.m[2]) ** 2));
          D[y * w + x] = sqrt(e);
          top = max(top, D[y * w + x]);
        }
      if (top < 0.06) return null;
      const H = new Array(64).fill(0);
      for (const v of D) H[min(63, floor((v / top) * 64))]++;
      let sum = 0;
      H.forEach((c, i) => (sum += c * i));
      let wb = 0,
        sb = 0,
        best = -1,
        t = 20;
      for (let i = 0; i < 64; i++) {
        wb += H[i];
        if (!wb || wb == n) continue;
        sb += i * H[i];
        const v = wb * (n - wb) * (sb / wb - (sum - sb) / (n - wb)) ** 2;
        if (v > best) {
          best = v;
          t = i;
        }
      }
      const at = ((t + 0.5) / 64) * top;
      for (let i = 0; i < n; i++) A_[i] = clamp(127.5 + ((D[i] - at) / at) * 260, 0, 255);
    }
    return ringsOf(A_, w, h, 0.02, 0.93);
  }
  function ringsOf(A_, w, h, least, most) {
    const pad = 6,
      W2 = w + 2 * pad,
      H2 = h + 2 * pad,
      B = new Uint8Array(W2 * H2);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        let s = 0,
          m = 0;
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            const x = i + u,
              y = j + v;
            if (x < 0 || y < 0 || x >= w || y >= h) continue;
            s += A_[y * w + x];
            m++;
          }
        B[(j + pad) * W2 + i + pad] = s / m;
      }
    const R = G.mask(B, W2, H2),
      big = max(0, ...R.rings.map(p => abs(G.areaOf(p)))),
      all = w * h * G.STEP ** 2,
      L = R.rings.filter(p => abs(G.areaOf(p)) > max(60, big * least));
    if (!L.length || big > most * all || big < 0.006 * all) return null;
    return L.map(P => P.map(p => [p[0] / G.STEP + w / 2, p[1] / G.STEP + h / 2]));
  }
  function carve(how) {
    cutting.how = how;
    note = '';
    ui.shapes = 'own';
    const pic = album.get(now);
    if (!pic) {
      asking = 'shape';
      $('lphoto').click();
      return;
    }
    if (how == 'trace') {
      ui.trace = now;
      tool('sketch');
      fit();
      dock();
      ask();
      return;
    }
    ui.trace = '';
    const L =
      how == 'main'
        ? standsOut(pic)
        : ringsOf(PH.part(pic.read, cutting.much, how == 'light'), pic.read.w, pic.read.h, 0.002, 0.985);
    if (!L) {
      if (how == 'main') {
        note = 'Nothing stands out by itself here. Go round the part you want with a finger or the mouse.';
        cutting.how = 'trace';
        ui.trace = now;
        tool('sketch');
        fit();
        dock();
        ask();
      } else {
        note = 'Nothing is left at this setting. Move the slider.';
        dock();
      }
      return;
    }
    const k = 600 / max(pic.read.w, pic.read.h),
      Q =
        how == 'main'
          ? setIn(L, 580)
          : L.map(P =>
              P.map(p => [round((p[0] - pic.read.w / 2) * k * 10) / 10, round((p[1] - pic.read.h / 2) * k * 10) / 10]),
            );
    const keep = { ...ui };
    reshape({
      t: 'own',
      L: Q.slice(0, 200).map(P => (P.length > 2900 ? P.filter((_, i) => i % ceil(P.length / 2900) == 0) : P)),
    });
    ui.trace = keep.trace;
  }
  let fitting = 0;
  async function figureFrom(P0, o = {}) {
    // any outline becomes a tile
    const me = ++fitting;
    $('lerr').hidden = false;
    $('lerr').textContent = 'Finding a way to make it fit';
    await new Promise(r => setTimeout(r, 30));
    let F = null;
    try {
      const I = TL.figure(P0, o.inn || []);
      let r,
        t = performance.now();
      while (!(r = I.next()).done)
        if (performance.now() - t > 60) {
          $('lerr').textContent = `Finding a way to make it fit ${round(r.value * 100)}%`;
          await new Promise(q => setTimeout(q, 0));
          t = performance.now();
          if (me != fitting || !open_) return;
        }
      F = r.value;
    } catch (e) {
      console.error(e);
    }
    if (me != fitting || !open_) return;
    $('lerr').hidden = true;
    if (!F) {
      complain('That shape cannot be made to fit. Try one with fewer thin parts.');
      return;
    }
    if (o.img) {
      F.img = o.img;
      F.cut = TL.evenly(P0, 300)
        .flat()
        .map(v => round(v * 10) / 10);
    } else if (!(o.inn || []).length) F.inn = [eyeOf(F)];
    if (P().f == 'morph') {
      const q = P(),
        M = A.by.morph,
        st = M.cleanStage({ ...M.full(q.p.path[here(q)]), k: 'own', fig: F });
      if (!st) {
        complain('That shape cannot be made to fit here. Try another one.');
        return;
      }
      kept_ = F;
      ui.ownstage = false;
      ui.trace = '';
      q.p.path[here(q)] = st;
      tool('');
      snug = true;
      change({ grow: true });
      return;
    }
    const was = P().f == 'lock' ? P() : null,
      q = A.start('lock', 'own');
    if (was) for (const k of ['size', 'turn', 'gap', 'morph']) q.p[k] = was.p[k];
    q.fig = F;
    const s = S.b && ui.part == 'b' ? { ...S, b: q } : { ...S, a: q };
    if (was) S = s;
    else turnTo(s);
    ui.trace = '';
    tool('');
    snug = true;
    change({ grow: true });
  }
  function eyeOf(F) {
    const L = Array.from({ length: F.P.length / 2 }, (_, i) => [F.P[2 * i], F.P[2 * i + 1]]),
      b = G.boxOf([L]);
    let best = null;
    for (let y = b[1]; y < b[3]; y += 0.03)
      for (let x = b[0]; x < b[2]; x += 0.03) {
        if (!G.within(L, x, y)) continue;
        let d = 9;
        for (const p of L) d = min(d, hypot(p[0] - x, p[1] - y));
        if (d < 0.085) continue;
        const v = y - 0.3 * min(d, 0.16) + 0.08 * abs(x);
        if (!best || v < best.v) best = { v, x, y };
      }
    const p = best || { x: 0, y: 0 };
    return {
      w: 0,
      z: 1,
      P: Array.from({ length: 14 }, (_, i) => [
        p.x + 0.032 * Math.cos((i / 14) * TAU),
        p.y + 0.032 * Math.sin((i / 14) * TAU),
      ])
        .flat()
        .map(v => round(v * 1000) / 1000),
    };
  }
  function cutFigure() {
    const pic = album.get(now);
    if (!pic) {
      asking = 'figure';
      $('lphoto').click();
      return;
    }
    const L = standsOut(pic);
    if (!L) {
      note = 'Nothing stands out by itself here. Go round the part you want.';
      ui.trace = now;
      tool('figure');
      fit();
      dock();
      ask();
      return;
    }
    note = '';
    figureFrom(G.thin(L.sort((a, b) => abs(G.areaOf(b)) - abs(G.areaOf(a)))[0], 0.6), { img: now });
  }
  const anyShape = () => {
    const w = pick([...WO.all.filter(w => !/eye|pizza|hamsa|windmill|tower|ship/.test(w.k)), ...ST.LIST.slice(0, 14)]);
    const R = Array.isArray(w)
      ? regionOf({ t: 'stamp', k: w[0] })
      : grid(430, 430, x =>
          WO.draw(
            x,
            w.ops.filter(o => o[0] != '-' && o[0] != '!'),
            396,
          ),
        );
    return R.rings.slice().sort((a, b) => abs(G.areaOf(b)) - abs(G.areaOf(a)))[0];
  };
  function spotOf(q, p) {
    // a point of the page -> which copy it lies on, and where on that tile
    const t = A.by.lock.tile(q),
      C = TL.group(t.T),
      O = TL.outline(t.T),
      s = q.p.size,
      m = Wild.mids(pics[S.b && ui.part == 'b' ? 1 : 0].R),
      g = (-(q.p.turn || 0) * Math.PI) / 180,
      u = p[0] - m[0],
      v = p[1] - m[1],
      z = [(u * Math.cos(g) - v * Math.sin(g)) / s, (u * Math.sin(g) + v * Math.cos(g)) / s],
      D = C.a[0] * C.b[1] - C.a[1] * C.b[0],
      i0 = round((z[0] * C.b[1] - z[1] * C.b[0]) / D),
      j0 = round((C.a[0] * z[1] - C.a[1] * z[0]) / D);
    let near = null;
    for (let i = i0 - 3; i <= i0 + 3; i++)
      for (let j = j0 - 3; j <= j0 + 3; j++)
        for (const M of C.moves) {
          const back = w => {
              const x = w[0] - i * C.a[0] - j * C.b[0] - M[3],
                y = w[1] - i * C.a[1] - j * C.b[1] - M[4],
                a = M[0] * x + M[1] * y,
                b = -M[1] * x + M[0] * y;
              return [a, M[2] ? -b : b];
            },
            l = back(z);
          if (G.within(O, ...l))
            return {
              t,
              at: l,
              to: w => {
                const x = w[0] - m[0],
                  y = w[1] - m[1];
                return back([(x * Math.cos(g) - y * Math.sin(g)) / s, (x * Math.sin(g) + y * Math.cos(g)) / s]);
              },
            };
        }
    return near;
  }
  $('lphoto').onchange = e => {
    const f = e.target.files[0];
    e.target.value = '';
    take(f, asking);
  };
  const over = document.createElement('p');
  over.id = 'drop';
  over.hidden = true;
  over.textContent = 'Drop the picture here';
  document.body.append(over);
  let hang = 0;
  const files = e =>
    [...((e.dataTransfer || e.clipboardData || { items: [] }).items || [])].some(i => i.kind == 'file');
  const mineNow = () => open_ || !$('start').hidden;
  addEventListener('dragover', e => {
    if (!files(e) || !mineNow()) return;
    e.preventDefault();
    over.hidden = false;
    clearTimeout(hang);
    hang = setTimeout(() => (over.hidden = true), 300);
  });
  addEventListener('drop', e => {
    over.hidden = true;
    if (!mineNow()) return;
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    if (!/json/.test(f.type)) take(f, purpose());
  });
  addEventListener('paste', e => {
    if (!mineNow() || (e.target.matches && e.target.matches('textarea,input'))) return;
    const f = [...(e.clipboardData ? e.clipboardData.files : [])][0];
    if (f) {
      e.preventDefault();
      take(f, purpose());
    }
  });
  const purpose = () =>
    !open_ ? 'pattern' : ui.step == 'shape' ? 'shape' : P().f == 'lock' ? 'figure'
      : P().f === 'stereo' && P().k !== 'photo' ? 'texture' : needsPic(P()) ? 'idea' : 'pattern';

  /* ---------- a hand on the picture ---------- */
  const fingers = new Map();
  let pinch = null,
    drag = null,
    turn = null, // a thing in space follows the hand: { p, from, on }
    splash = 0, // when a drop fell into the water: its rings are shown for a moment
    shove = null;
  const gripOf = () => (!ui.tool && !isLong() && F().grip?.(P())) || '',
    unturn = () => {
      // a second finger came, or the touch was taken away
      if (turn?.on) {
        Object.assign(P().p, turn.from);
        live();
      }
      turn = null;
    };
  const spot = e => {
      const r = $('lcv').getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    },
    world = p => [(p[0] - V.x) / V.k, (p[1] - V.y) / V.k],
    zoom = (f, x = W / 2, y = H / 2) => {
      const k = clamp(V.k * f, 0.05, 12);
      V.x = x - ((x - V.x) * k) / V.k;
      V.y = y - ((y - V.y) * k) / V.k;
      V.k = k;
      snug = false;
      ask();
    };
  const cv = $('lcv');
  cv.addEventListener('pointerdown', e => {
    if (fingers.size >= 2) return;
    walk = null;
    cv.setPointerCapture(e.pointerId);
    const p = spot(e);
    fingers.set(e.pointerId, p);
    if (grow < 1) grow = 1;
    if (fingers.size == 2) {
      stroke = null;
      drag = null;
      shove = null;
      unturn();
      const [a, b] = [...fingers.values()];
      pinch = { d: hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], V: { ...V } };
      ask();
      return;
    }
    if (ui.tool == 'push' && e.button == 0) {
      const z = world(p),
        l = spotOf(P(), z);
      if (l) shove = { ...l, last: l.at };
    } else if (ui.tool && e.button == 0) stroke = [world(p)];
    else if (e.button == 0 && !e.shiftKey && gripOf()) turn = { p, from: { ...P().p } };
    else drag = { p, V: { ...V } };
    ask();
  });
  cv.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return;
    const p = spot(e);
    fingers.set(e.pointerId, p);
    if (pinch && fingers.size > 1) {
      const [a, b] = [...fingers.values()],
        d = hypot(a[0] - b[0], a[1] - b[1]),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        k = pinch.d ? clamp((pinch.V.k * d) / pinch.d, 0.05, 12) : pinch.V.k;
      if (!pinch.d) {
        pinch.d = d;
        pinch.m = m;
      }
      V.k = k;
      V.x = m[0] - ((pinch.m[0] - pinch.V.x) * k) / pinch.V.k;
      V.y = m[1] - ((pinch.m[1] - pinch.V.y) * k) / pinch.V.k;
      snug = false;
      ask();
      return;
    }
    if (shove) {
      const q = P(),
        l = shove.to(world(p)),
        T =
          shove.T ||
          (shove.T = JSON.parse(JSON.stringify({ id: shove.t.T.id, s: shove.t.T.s, z: shove.t.T.z, E: shove.t.T.E })));
      if (hypot(l[0] - shove.last[0], l[1] - shove.last[1]) > 0.012) {
        if (TL.push(T, shove.last, [l[0] - shove.last[0], l[1] - shove.last[1]], 0.34)) {
          q.edge = { id: T.id, E: T.E.map(L => L.flat().map(v => round(v * 1000) / 1000)) };
          shove.last = l;
          grow = 1;
          live();
        }
      }
      return;
    }
    if (turn) {
      const x = p[0] - turn.p[0],
        y = p[1] - turn.p[1];
      if (!turn.on && hypot(x, y) < 4) return;
      if (!turn.on && alive) build();
      turn.on = true;
      Object.assign(P().p, F().drag(P(), turn.from, x / V.k, y / V.k, world(turn.p), R0));
      live();
      ask();
      return;
    }
    if (stroke) {
      for (const c of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
        const z = world(spot(c)),
          l = stroke[stroke.length - 1];
        if (hypot(z[0] - l[0], z[1] - l[1]) * V.k > 2) stroke.push(z);
      }
      ask();
    } else if (drag) {
      V.x = drag.V.x + p[0] - drag.p[0];
      V.y = drag.V.y + p[1] - drag.p[1];
      if (hypot(p[0] - drag.p[0], p[1] - drag.p[1]) > 3) snug = false;
      ask();
    }
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (pinch) {
      if (!fingers.size) pinch = null;
      return;
    }
    drag = null;
    if (turn) {
      const { on, from, p } = turn,
        now = P().p;
      turn = null;
      if (F().tap?.(P())) {
        if (!on) Object.assign(now, F().drag(P(), from, 0, 0, world(p), R0));
        if (!calm) splash = performance.now();
        ask();
      } else if (!on) return;
      for (const k in from) if (now[k] !== from[k] && typeof now[k] == 'number') now[k] = round(now[k]);
      change();
      return;
    }
    if (shove) {
      const did = shove.T;
      shove = null;
      if (did) change();
      return;
    }
    if (!stroke) return;
    const P0 = stroke;
    stroke = null;
    if (ui.tool == 'mark') {
      const q = P(),
        l = spotOf(q, P0[0]);
      if (l) {
        const L = P0.map(l.to);
        if (L.length < 2) L.push([L[0][0] + 0.002, L[0][1]]);
        const O = [L[0]];
        for (const p of L)
          if (hypot(p[0] - O[O.length - 1][0], p[1] - O[O.length - 1][1]) > 0.015 || p == L[L.length - 1]) O.push(p);
        q.ink = [
          ...(q.ink || []),
          {
            c: 0,
            w: round((penOf() / q.p.size) * 1000) / 1000,
            pts: O.slice(0, 190).map(p => p.map(v => round(v * 1000) / 1000)),
          },
        ].slice(-40);
        change();
      }
      return;
    }
    if (ui.tool == 'snip') {
      snip(P0);
      return;
    }
    if (ui.tool == 'draw' || ui.tool == 'rub') {
      const q = P(),
        f = F();
      if (ui.tool == 'rub') {
        const i = f.under(q, P0[0], 12 / V.k);
        if (i < 0) {
          complain('Nothing there. Tap right on a line.');
          return ask();
        }
        q.ink = f.strokes(q).filter((_, j) => j != i);
      } else {
        const s = f.stroke(P0, brushOf());
        if (!s) {
          complain('That was too short. Draw a longer line.');
          return ask();
        }
        const old = R0.page ? f.strokes(q) : q.ink || []; // in a shape the example makes room
        if (old.length >= f.MOST) {
          complain(`That is as many lines as one drawing can keep: ${f.MOST}.`);
          return ask();
        }
        s.c = dyeOf();
        q.ink = [...copy(old), s];
      }
      change();
      return;
    }
    if (ui.tool == 'figure') {
      const a = P0[0],
        b = P0[P0.length - 1],
        len = P0.reduce((s, p, i) => (i ? s + hypot(p[0] - P0[i - 1][0], p[1] - P0[i - 1][1]) : 0), 0);
      if (P0.length < 8 || hypot(a[0] - b[0], a[1] - b[1]) > 0.35 * len) {
        complain('Go all the way round, back to where you began.');
        ask();
        return;
      }
      const R = grid(620, 620, x => poly(x, [P0])),
        L = R.rings.slice().sort((a, b) => abs(G.areaOf(b)) - abs(G.areaOf(a)))[0];
      if (!L || abs(G.areaOf(L)) < 900) {
        ask();
        return;
      }
      const pic = ui.trace && album.get(ui.trace),
        k = pic ? max(pic.read.w, pic.read.h) / 600 : 1;
      figureFrom(
        pic ? L.map(p => [p[0] * k + pic.read.w / 2, p[1] * k + pic.read.h / 2]) : L,
        pic ? { img: ui.trace } : {},
      );
      return;
    }
    if (ui.tool == 'ink') {
      const q = P(),
        m = Wild.mids(pics[S.b && ui.part == 'b' ? 1 : 0].R),
        g = (-(q.p.turn || 0) * Math.PI) / 180;
      q.ink = [...(q.ink || []), { c: inkOf(), w: penOf(), pts: smooth(P0, m, g) }].slice(-40);
      change();
      return;
    }
    if (P0.length < 6) {
      ask();
      return;
    }
    const a = P0[0],
      b = P0[P0.length - 1],
      l = P0.reduce((s, p, i) => (i ? s + hypot(p[0] - P0[i - 1][0], p[1] - P0[i - 1][1]) : 0), 0),
      closed = hypot(a[0] - b[0], a[1] - b[1]) < 0.28 * l;
    if (l * V.k < 40) {
      ask();
      return;
    }
    const old = S.shape.t == 'own' && !ui.trace ? S.shape.L : [],
      traced = !!ui.trace,
      c = 620,
      R = grid(c, c, x => {
        const k = 1 / G.STEP;
        poly(x, old);
        x.lineJoin = x.lineCap = 'round';
        x.beginPath();
        P0.forEach((p, i) => (i ? x.lineTo(p[0] * k, p[1] * k) : x.moveTo(p[0] * k, p[1] * k)));
        if (closed) {
          x.closePath();
          x.fill('nonzero');
          x.lineWidth = 5;
        } else x.lineWidth = 62 * k;
        x.stroke();
      });
    if (R.rings.length) {
      S.shape = { t: 'own', L: R.rings.map(P => P.map(p => [round(p[0] * 10) / 10, round(p[1] * 10) / 10])) };
      snug = false;
      if (traced) {
        ui.trace = '';
        tool('');
        snug = true;
        note = '';
      }
      change({ grow: true });
    }
  };
  const crosses = (a, b, c, d) => {
      const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return side(a, b, c) > 0 != side(a, b, d) > 0 && side(c, d, a) > 0 != side(c, d, b) > 0;
    },
    snip = L => {
      // a tap turns one crossing: cut, joined the other way, crossed. A line cuts every way from cell to cell that it goes over
      const q = P(),
        spots = pics[S.b && ui.part == 'b' ? 1 : 0].spots || [],
        old = q.cuts?.at || [],
        same = z => c => hypot(c[0] - z.p[0], c[1] - z.p[1]) < 1,
        state = z => (old.find(same(z)) || [0, 0, z.s])[2],
        tap = L.every(p => hypot(p[0] - L[0][0], p[1] - L[0][1]) * V.k < 10);
      let hit;
      if (tap) {
        const far = z => hypot(z.at[0] - L[0][0], z.at[1] - L[0][1]),
          z = spots.reduce((a, b) => (!a || far(b) < far(a) ? b : a), null);
        hit = z && far(z) * V.k < 24 ? [[z, (state(z) + 1) % 3]] : [];
      } else
        hit = spots
          .filter(z => {
            const reach = min(...[z.a, z.b].map(e => hypot(e[0] - z.at[0], e[1] - z.at[1]))) * 1.5, // the middle of a long cell can lie far off
              ends = [z.a, z.b].map(e => {
                const l = hypot(e[0] - z.at[0], e[1] - z.at[1]) || 1,
                  k = min(1, reach / l);
                return [z.at[0] + (e[0] - z.at[0]) * k, z.at[1] + (e[1] - z.at[1]) * k];
              });
            return state(z) != 1 && L.some((p, i) => i && ends.some(e => crosses(L[i - 1], p, e, z.at)));
          })
          .map(z => [z, 1]);
      if (!hit.length) {
        complain('Nothing to cut there. Tap where two strands cross, or drag right across them.');
        return ask();
      }
      const free = !q.p.gaps && !q.p.single, // nothing else opens crossings, so a closed one needs no note
        at = [
          ...old.filter(c => !hit.some(([z]) => same(z)(c))),
          ...hit.filter(([, s]) => s || !free).map(([z, s]) => [...z.p.map(v => round(v * 10) / 10), s]),
        ];
      if (at.length > 400) {
        complain('That is as many cuts as one knot can keep.');
        return ask();
      }
      if (at.length) q.cuts = { of: A.cutOf(q), on: ground(), at };
      else delete q.cuts;
      change();
    };
  const smooth = (Q, m, g) => {
    const L = [];
    let p = null;
    for (const q of Q) {
      if (p && hypot(q[0] - p[0], q[1] - p[1]) < 3 && q != Q[Q.length - 1]) continue;
      L.push(q);
      p = q;
    }
    for (let r = 0; r < 2; r++)
      for (let i = 1; i < L.length - 1; i++)
        L[i] = [(L[i - 1][0] + 2 * L[i][0] + L[i + 1][0]) / 4, (L[i - 1][1] + 2 * L[i][1] + L[i + 1][1]) / 4];
    return L.map(([x, y]) => {
      const u = x - m[0],
        v = y - m[1];
      return [
        round((u * Math.cos(g) - v * Math.sin(g)) * 10) / 10,
        round((u * Math.sin(g) + v * Math.cos(g)) * 10) / 10,
      ];
    }).concat(L.length > 1 ? [] : [[round((L[0][0] - m[0]) * 10) / 10 + 0.1, round((L[0][1] - m[1]) * 10) / 10]]);
  };
  cv.addEventListener('pointerup', lift);
  cv.addEventListener('pointercancel', e => {
    if (!fingers.delete(e.pointerId)) return;
    unturn();
    stroke = drag = shove = null;
    if (!fingers.size) pinch = null;
    ask();
  });
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      walk = null;
      const p = spot(e);
      zoom(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.0018)), ...p);
    },
    { passive: false },
  );
  cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (
      !open_ ||
      document.querySelector('dialog[open]') ||
      e.target.matches('textarea,input:not([type=range]):not([type=checkbox])')
    )
      return;
    const k = e.key.toLowerCase(),
      m = e.ctrlKey || e.metaKey;
    if (m && k == 'z') {
      e.preventDefault();
      step(e.shiftKey ? 1 : -1);
    } else if (m && k == 'y') {
      e.preventDefault();
      step(1);
    } else if (m) return;
    else if (/^[1-4]$/.test(k)) DO.step(STEPS[k - 1][0]);
    else if (k == 's' || (k == ' ' && e.target == cv)) {
      e.preventDefault();
      k == 's' ? DO.surprise() : $('lplay').click();
    } else if (k == 'escape' && ui.tool) {
      tool('');
      dock();
      ask();
    }
  });
  new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(),
      d = min(2, devicePixelRatio || 1);
    if (!r.width) return;
    const dx = (r.width - W) / 2,
      dy = (r.height - H) / 2;
    W = r.width;
    H = r.height;
    cv.width = round(W * d);
    cv.height = round(H * d);
    if (!S || active) return;
    if (snug) fit();
    else {
      V.x += dx;
      V.y += dy;
    }
    paint();
  }).observe(cv);

  /* ---------- files ---------- */
  function shot(long, pad) {
    const b = boxNow(),
      w = b[2] - b[0],
      h = b[3] - b[1],
      k = long / max(w, h),
      even = v => max(2, 2 * round((v * k) / 2)),
      Wp = even(w),
      Hp = even(h);
    return { w: Wp, h: Hp, k, x: Wp / 2 - ((b[0] + b[2]) / 2) * k, y: Hp / 2 - ((b[1] + b[3]) / 2) * k, box: b };
  }
  const name = () =>
      A.by[S.a.f].name.toLowerCase().replace(/[^a-z]+/g, '-') + (S.a.k && !/^\d+$/.test(S.a.k) ? '-' + S.a.k : ''),
    blobOf = c => new Promise((r, no) => c.toBlob(b => (b ? r(b) : no(Error('no picture'))), 'image/png'));
  function rectangle(l) {
    // In the frame of a, both translations must close the lattice AND its colour cycle.
    // Atlas.paint offsets colours by (i + 2*j) modulo tones for the cell i*a + j*b.
    const { a, b } = l,
      g = Math.atan2(a[1], a[0]),
      c = Math.cos(g),
      s = Math.sin(g),
      w = hypot(...a),
      x = b[0] * c + b[1] * s,
      y = b[1] * c - b[0] * s;
    if (!(w > 0 && abs(y) > 0)) return null;
    const tones = l.tones || 1;
    for (let j = 1; j <= (tones > 1 ? 96 : 12); j++) {
      const shift = (j * x) / w,
        i = -round(shift);
      if (abs(shift + i) > 1e-8 || (i + 2 * j) % tones) continue;
      return { w: w * tones, h: abs(j * y), g, off: abs(shift + i) };
    }
    return null;
  }
  // A sheet of another size. A page is drawn anew to fill it; a shape or a slow pattern is laid on it whole.
  const SHEETS = { story: [1080, 1920, 219, 390], film: [1080, 1920, 219, 390], card: [1748, 1240, 360, 255] };
  function sheetOf(kind) {
    const [w, h, a, b] = SHEETS[kind],
      anew = R0.page && !S.b && !heavy(S.a, R0) && !pics.some(p => p.room || p.error),
      R = anew ? G.page(a, b) : R0,
      still = anew ? frame(undefined, {}, R) : pics,
      box = boxNow(R, still),
      m = anew ? 0 : 0.06 * w,
      k = (anew ? max : min)((w - 2 * m) / (box[2] - box[0]), (h - 2 * m) / (box[3] - box[1]));
    return { w, h, k, x: w / 2 - ((box[0] + box[2]) / 2) * k, y: h / 2 - ((box[1] + box[3]) / 2) * k, R, still, box };
  }
  // The drawing without its ground, also where the ground shows through a gap: draw it on black and on white,
  // and whatever differs is a hole. This keeps soft edges soft on any cloth.
  async function cutOut(g, stale, tell) {
    const on = async (ground, n) => {
        const c = canvas(g.w, g.h),
          x = c.getContext('2d', { willReadFrequently: true });
        const scan = picture(x, g.w, g.h, g.k, g.x, g.y, {
          u: 1, bg: ground, ground, n: 'file', sliced: true,
          frame: pics.map(p => ({ ...p, ground, pal: p.pal.map((v, i) => (i && v != S.col.gr ? v : ground)) })),
        });
        await drain(scan, stale, v => tell((n + v) / 2));
        return x;
      },
      dark = await on('#000000', 0);
    if (stale()) return null;
    const light = await on('#ffffff', 1);
    for (let y = 0; y < g.h && !stale(); y += 256) {
      const h = min(256, g.h - y),
        I = dark.getImageData(0, y, g.w, h),
        a = I.data,
        b = light.getImageData(0, y, g.w, h).data;
      for (let i = 0; i < a.length; i += 4) {
        const v = 255 - max(0, b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2]);
        if (v > 0) for (let j = 0; j < 3; j++) a[i + j] = min(255, (a[i + j] * 255) / v);
        a[i + 3] = v;
      }
      dark.putImageData(I, 0, y);
      await pauseWork();
    }
    light.canvas.width = light.canvas.height = 0;
    return dark.canvas;
  }
  async function seamless(px) {
    const l = tileLayer();
    if (!l) return null;
    const t = rectangle(l),
      tw = t.w,
      th = t.h,
      k = px / max(tw, th),
      c = canvas(max(1, round(tw * k)), max(1, round(th * k))),
      x = c.getContext('2d'),
      R = G.page(tw / 2, th / 2),
      q = { ...l, turn: (-t.g * 180) / Math.PI, at_: null, stages: null };
    x.fillStyle = pics[0].pal[0];
    x.fillRect(0, 0, c.width, c.height);
    x.setTransform(c.width / tw, 0, 0, c.height / th, c.width / 2, c.height / 2);
    A.paint(x, [{ layers: [q], R, pal: pics[0].pal, clip: false }], { u: 1, R, edge: 0, lend: lend('tile') });
    return c;
  }
  async function save(kind) {
    settle();
    if (active && !(await active.promise)) return;
    if (missingPhoto() || (kind != 'json' && invalidDrawing()) || (kind == 'tile' && !tileLayer()) || (/anim|cord/.test(kind) && !flatPlan())) return;
    clearExport();
    const me = job,
      R = $('lres'),
      stale = () => me != job || !open_;
    quick = false;
    build();
    R.innerHTML = '<p></p><progress max="1" value="0"></progress>';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.onclick = () => { if (!stale()) clearExport(); };
    R.append(cancel);
    const say = R.firstChild,
      bar = R.querySelector('progress'),
      prog = (i, n, t) => {
        bar.value = i / n;
        say.textContent = `${t} ${round((i / n) * 100)}%`;
      },
      see = () => {
        if (R.isConnected) R.scrollIntoView({ block: 'nearest' });
      };
    say.textContent = 'Preparing the file';
    see();
    await new Promise(r => setTimeout(r, 30));
    if (stale()) return;
    try {
      let blob,
        ext = kind,
        file = name();
      const bg = R0.page ? null : ui.clear ? null : S.col.gr;
      if (kind == 'chart') {
        handOver();
        return;
      }
      if (kind == 'json')
        blob = new Blob([JSON.stringify({ app: 'kaleidozoo', v: 3, lib: packed(S) })], { type: 'application/json' });
      else if (kind == 'cord') {
        blob = new Blob([root.Cord.pdf({}, flatPlan(), cordOf())], { type: 'application/pdf' });
        ext = 'pdf';
        file += '-cord';
      } else if (kind == 'anim') {
        const P = flatPlan(),
          b = P.box,
          m = 0.04 * max(b[2] - b[0], b[3] - b[1]);
        blob = new Blob(
          [K.svgAnimated(P, { box: [b[0] - m, b[1] - m, b[2] + m, b[3] + m], bg: R0.page || !ui.clear ? S.col.gr : null, seconds: 6 })],
          { type: 'image/svg+xml' },
        );
        ext = 'svg';
        file += '-animated';
      } else if (kind == 'svg') {
        const b = boxNow(), images = new Map();
        for (const p of pics) for (const l of p.layers) {
          if (!l.stamp?.sourceCanvas) continue;
          say.textContent = 'Preparing embedded picture';
          const image = await blobOf(l.stamp.sourceCanvas(p.pal));
          if (stale()) return;
          images.set(l, await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(image);
          }));
          if (stale()) return;
        }
        const scan = A.svgSteps(pics, {
          images,
          box: b,
          bg: R0.page ? S.col.gr : ui.clear ? null : S.col.gr,
          edge: S.edge,
          ink: look.ink,
          R: R0,
          seam: true,
        });
        const s = await drain(scan, stale, v => prog(v, 1, 'Writing paths'));
        if (stale()) return;
        // Chunk the UTF-8 conversion as well as the path formatting.
        const chunks = [];
        for (let i = 0; i < s.length;) {
          let end = min(i + 262144, s.length);
          if (end < s.length && /[\uD800-\uDBFF]/.test(s[end - 1])) end--;
          chunks.push(new Blob([s.slice(i, end)]));
          i = end;
          if (i < s.length) {
            prog(i, s.length, 'Encoding SVG');
            await pauseWork();
            if (stale()) return;
          }
        }
        blob = new Blob(chunks, { type: 'image/svg+xml' });
      } else if (kind == 'png') {
        const g = pngShot(),
          c = canvas(g.w, g.h);
        const scan = picture(c.getContext('2d'), g.w, g.h, g.k, g.x, g.y, { u: 1, bg, n: 'file', sliced: true });
        await drain(scan, stale, v => prog(v, 1, 'Painting'));
        if (stale()) return;
        say.textContent = 'Encoding PNG';
        bar.removeAttribute('value');
        blob = await blobOf(c);
      } else if (kind == 'story' || kind == 'card') {
        const g = sheetOf(kind),
          c = canvas(g.w, g.h);
        const scan = picture(c.getContext('2d'), g.w, g.h, g.k, g.x, g.y, {
          u: 1, bg: S.col.gr, n: 'file', sliced: true, region: g.R, frame: g.still,
        });
        await drain(scan, stale, v => prog(v, 1, 'Painting'));
        if (stale()) return;
        blob = await blobOf(c);
        ext = 'png';
        file += '-' + kind;
      } else if (kind == 'shirt') {
        const g = shot(mobile ? 3000 : 4000);
        let c;
        if (R0.page) c = await cutOut(g, stale, v => prog(v, 1, 'Cutting out the ground'));
        else {
          c = canvas(g.w, g.h);
          await drain(picture(c.getContext('2d'), g.w, g.h, g.k, g.x, g.y, { u: 1, n: 'file', sliced: true }), stale, v => prog(v, 1, 'Painting'));
        }
        if (stale()) return;
        blob = await blobOf(c);
        ext = 'png';
        file += '-shirt';
      } else if (kind == 'tile') {
        blob = await blobOf(await seamless(min(2160, ui.px)));
        ext = 'png';
        file += '-tile';
      } else {
        const moving = moves() && !isLong();
        let lastFrame = -1,
          filmFrame;
        const T = isLong() ? strollTime() : moving ? pace() : pace() * 0.9,
          sec = pace() * 0.7,
          fps = S.way == 'live' ? 30 : 15,
          story = kind == 'film' && sheetOf(kind),
          g = story || shot(kind == 'gif' ? min(720, ui.px) : min(2160, ui.px)),
          far = isLong(),
          b = R0.box,
          lies = b[2] - b[0] > b[3] - b[1];
        if (far) {
          // the film walks along the print, in a square window
          g.w = g.h = 2 * round(min(kind == 'gif' ? 480 : 1080, ui.px) / 2);
          g.k = g.w / min(b[2] - b[0], b[3] - b[1]);
        }
        let print = null;
        const c = canvas(g.w, g.h),
          q = c.getContext('2d', { willReadFrequently: kind == 'gif' }),
          draw = t => {
            if (stale()) return;
            if (moving) {
              const n = floor(((t / T) % 1) * T * fps + 1e-6);
              if (n != lastFrame) {
                lastFrame = n;
                filmFrame = frame(n / (T * fps), { quick: false, fine: min(1080, max(g.w, g.h)) }, story ? story.R : R0);
              }
              return still(99);
            }
            if (!far) return still(t);
            const u = clamp((t - 0.6) / (T - 1.4), 0, 1),
              v = (u < 0.08 ? (u * u) / 0.16 : u > 0.92 ? 0.92 - (1 - u) ** 2 / 0.16 : u - 0.04) / 0.92;
            q.fillStyle = S.col.gr;
            q.fillRect(0, 0, g.w, g.h);
            const e = v * ((lies ? print.width : print.height) - g.w);
            q.drawImage(print, lies ? -e : 0, lies ? 0 : -e);
          },
          whole = async () => {
            // painted once, then slid along
            const w = round((b[2] - b[0]) * g.k),
              h = round((b[3] - b[1]) * g.k),
              c = canvas(w, h);
            const scan = picture(c.getContext('2d'), w, h, g.k, -b[0] * g.k, -b[1] * g.k, {
              u: 1, bg: S.col.gr, n: 'print', sliced: true,
            });
            await drain(scan, stale, v => prog(v, 1, 'Painting'));
            return c;
          },
          still = t => picture(q, g.w, g.h, g.k, g.x, g.y, { u: clamp(t / sec, 0, 1), bg: S.col.gr, n: 'film', frame: filmFrame || (story ? story.still : undefined), region: story ? story.R : undefined });
        if (far) {
          print = await whole();
          if (stale()) return;
        }
        if (kind == 'gif') {
          const cs = 6,
            n = round((T * 100) / cs),
            M = K.gif(g.w, g.h, cs);
          for (let i = 0; i < n; i++) {
            if (stale()) return;
            draw((i * cs) / 100);
            M.add(q.getImageData(0, 0, g.w, g.h).data, i == n - 1 && !moving ? 90 : cs);
            prog(i, n, 'Drawing frames');
            await pauseWork();
          }
          blob = new Blob([M.end()], { type: 'image/gif' });
        } else {
          const v = await page().video(c, draw, T, g, prog, stale);
          if (!v) return;
          blob = v.blob;
          ext = v.ext;
        }
      }
      if (stale()) return;
      file += '.' + ext;
      const url = (previewUrl = URL.createObjectURL(blob));
      R.innerHTML = '';
      if (!/json|pdf/.test(ext)) {
        const el = document.createElement(/mp4|webm/.test(ext) ? 'video' : 'img');
        if (el.localName == 'video') el.controls = el.loop = el.muted = el.autoplay = el.playsInline = true;
        else el.alt = 'Preview of the file';
        el.onload = el.onloadeddata = see;
        if (ext === 'svg' && blob.size > 1e6) {
          // Decoding millions of path coordinates can stall the download UI.
          const show = document.createElement('button');
          show.type = 'button';
          show.textContent = 'Preview SVG';
          show.onclick = () => {
            el.src = url;
            show.replaceWith(el);
          };
          R.append(show);
        } else {
          el.src = url;
          R.append(el);
        }
        if (kind == 'tile') {
          el.hidden = true;
          const d = document.createElement('div');
          d.className = 'tiled';
          d.style.backgroundImage = `url(${url})`;
          d.setAttribute('role', 'img');
          d.setAttribute('aria-label', 'The tile, laid side by side');
          R.append(d);
        }
      }
      const p = document.createElement('p'),
        b = document.createElement('button');
      b.type = 'button';
      b.className = 'main';
      b.textContent = 'Save again';
      b.onclick = async () => (p.textContent = await page().save(file, blob));
      R.append(p, b);
      p.textContent = file;
      see();
      const m = await page().save(file, blob),
        n = blob.size;
      if (!stale()) p.textContent = `${m} (${n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : max(1, round(n / 1e3)) + ' KB'})`;
    } catch (e) {
      console.error(e);
      if (!stale()) R.textContent = 'That file could not be made. Choose a smaller size or another format.';
    }
  }
  function handOver() {
    // the picture becomes a piece on squared paper
    const b = boxNow(),
      w = b[2] - b[0],
      h = b[3] - b[1],
      q = S.a,
      exact = ((q.f == 'grid' && !q.p.turn) || (q.f == 'mine' && q.k == 'squares')) && !S.b,
      across = exact ? min(150, round(w / q.p.size)) : w > h ? 110 : round((110 * w) / h),
      W2 = exact ? across * 8 : 900,
      k = W2 / w,
      c = canvas(W2, round(h * k));
    picture(c.getContext('2d'), c.width, c.height, k, -b[0] * k, -b[1] * k, { u: 1, bg: S.col.gr, n: 'file' });
    const pal = [...new Set([S.col.gr, ...pics.flatMap(p => p.pal), ...(R0.page ? [] : [look.ink])])].slice(0, 7);
    tuck();
    hide();
    page().toChart({ c, across, pal });
  }

  /* ---------- coming and going ---------- */
  function portrait() {
    const g = shot(296),
      c = canvas(296, 200),
      x = c.getContext('2d'),
      b = boxNow(),
      k = R0.page ? max(296 / (b[2] - b[0]), 200 / (b[3] - b[1])) : min(276 / (b[2] - b[0]), 184 / (b[3] - b[1]));
    picture(x, 296, 200, k, 148 - ((b[0] + b[2]) / 2) * k, 100 - ((b[1] + b[3]) / 2) * k, {
      u: 1,
      bg: S.col.gr,
      n: 'file',
    });
    return c.toDataURL('image/jpeg', 0.82);
  }
  function tuck() {
    if (active) return;
    settle();
    if (active || !S || !dirty) return;
    build();
    home.id = page().keep(home.id, { ins: 'lab', d: packed(S), pic: portrait(), n: A.by[S.a.f].name });
    dirty = page().shelfPending;
    const warning = $('storageWarning').textContent;
    if (dirty) complain(warning);
    else if ($('lerr').textContent === warning) $('lerr').hidden = true;
  }
  const shapeTab = z =>
    ({ page: 'page', word: 'word', stamp: 'every', own: 'own' })[z.t] ||
    (WO.SILLY.some(w => w[0] == z.k) ? 'silly' : 'world');
  let returnTo = null;
  const present = (s, id, o) => show(s, id, { ...o, interactive: true });
  function show(s, id, o = {}) {
    stopJob();
    interactive = !!o.interactive;
    grow = 1;
    fingers.clear();
    cropPointer = pinch = drag = turn = stroke = shove = null;
    splash = 0;
    returnTo = o.returnTo || null;
    opening++;
    fitting++;
    clearTimeout(DO.wait);
    clearTimeout(DO.err);
    $('lerr').hidden = true;
    walk = null;
    clearTimeout(rest);
    clearTimeout(letterTimer);
    letterTimer = 0;
    typing = false;
    S = s;
    home = { id: id || 0 };
    dirty = !!id && page().shelfPending;
    hist = [];
    homes = [];
    visit.clear();
    hi = -1;
    open_ = true;
    snug = true;
    quick = false;
    ui = {
      ...ui,
      step: o.step || 'pattern',
      part: 'a',
      shapes: shapeTab(S.shape),
      rule: false,
      tool: '',
      more: false,
      files: false,
      trace: '',
    };
    photo = null;
    kept_ = null;
    if (!s.a.img && !(s.a.fig && s.a.fig.img) && !s.a.tint) now = '';
    else now = [s.a.img, s.a.tint, s.a.fig && s.a.fig.img].filter(k => k && k != DEMO)[0] || '';
    note = '';
    $('lab').hidden = false;
    $('start').inert = true;
    $('lcv').focus({ preventScroll: true });
    return change({ grow: o.grow });
  }
  function hide() {
    stopJob();
    stopPreview();
    stopSmall();
    preview = null;
    pics = [];
    made.clear();
    regions.clear();
    shared.clear();
    little.clear();
    A.by.words?.clearFields();
    for (const key of Object.keys(layers)) delete layers[key];
    open_ = false;
    clearExport();
    $('lab').hidden = true;
    $('start').inert = false;
  }
  function shut() {
    if (active) cancelJob();
    if (!open_) return;
    tuck();
    if (active) return active.promise.then(ok => ok && open_ && shut());
    hide();
    page().cards();
    if (page().shelfPending) $('storageWarning').scrollIntoView({ block: 'center' });
    const b = returnTo || $('start').querySelector('[data-fam="' + S.a.f + '"]');
    returnTo = null;
    if (b) b.focus({ preventScroll: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && open_) tuck();
  });
  const featured = ['morph', 'words', 'stereo'].filter(k => A.by[k]);
  const WALL = beside([
    'wall',
    'classic',
    'star',
    'mine',
    ...featured,
    'lock',
    'knot',
    'number',
    'braid',
    'quasi',
    'nature',
    'art',
    'border',
    'line',
    'grow',
    'panel',
    'grid',
    ...A.FAM.filter(f => f.idea && !featured.includes(f.id)).map(f => f.id),
  ]);
  $('wall').innerHTML = WALL.map(k => A.by[k])
    .map(
      f =>
        `<button type="button" data-fam="${f.id}"><img src="p-${f.id}.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span style="background:${setOf(DRESS[f.id]).gr};color:${CO.lum(setOf(DRESS[f.id]).gr) > 0.3 ? '#14242b' : '#f7efdc'}"><b>${f.name}</b>${f.born}</span></button>`,
    )
    .join('');
  $('luck').onclick = () => {
    present(fresh('wall'), 0);
    wild();
  };
  $('wall').addEventListener('click', e => {
    const b = e.target.closest('[data-fam]');
    if (b) present(fresh(b.dataset.fam), 0, { grow: true, returnTo: b });
  });
  root.Library = {
    open: (d, id, interactive = false) => {
      const s = clean(d);
      if (s) show(s, id, { step: 'play', interactive });
      return !!s;
    },
    clean,
    get busy() {
      return open_;
    },
    state: () => (open_ ? S : null),
    fresh,
    show,
    present,
    get ready() { return active?.promise || Promise.resolve(true); },
    DO,
    tuck,
    shut,
    sample,
    get inside() {
      return { S, ui, pics, R0, V, last, grow, hist, cur: home.id };
    },
    change,
    seek,
    take,
    addPicture: canvas => enter(canvas, canvas.width, canvas.height),
    useIt,
    standsOut,
    figureFrom,
    cut: carve,
    spotOf,
    album,
    now: () => now,
    SETS,
    DRESS,
    FIRST,
    rectangle,
    seamless,
    picture,
    shot,
    build,
    svg: () => A.svg(pics, { box: boxNow(), bg: S.col.gr, edge: S.edge, ink: look.ink, R: R0, seam: true }),
  };
})(typeof globalThis != 'undefined' ? globalThis : this);
