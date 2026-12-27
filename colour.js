/* Which colours go together: second colours for any colour, sets of ribbons that grow out of one colour or out of a picture,
   and themes for feasts and cloths. Lightness, strength and hue are those of OKLCH, where equal steps look equal. */
(function (root) {
  'use strict';
  const PR = typeof module != 'undefined' && module.exports ? require('./prints.js') : root.Prints,
    { PI, sin, cos, min, max, abs, floor, round, hypot, cbrt, atan2, sqrt } = Math,
    TAU = 2 * PI,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  /* ---------- colours ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
    lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    out = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055),
    write = L => '#' + L.map(v => clamp(round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const fromRgb = (r, g, b) => {
    r = lin(r);
    g = lin(g);
    b = lin(b);
    const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
      m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
      s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const toLin = (L, a, b) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  };
  const lab = h => fromRgb(...rgb(h)),
    lch = h => {
      const [L, a, b] = lab(h);
      return [L, hypot(a, b), atan2(b, a)];
    },
    fits = v => v.every(x => x > -2e-4 && x < 1.0002);
  function hex(L, C, H) {
    // a colour that is too strong for a screen loses strength, not its hue
    L = clamp(L, 0, 1);
    const at = c => toLin(L, c * cos(H), c * sin(H));
    if (!fits(at(C))) {
      let a = 0,
        b = C;
      for (let i = 0; i < 24; i++) {
        const m = (a + b) / 2;
        fits(at(m)) ? (a = m) : (b = m);
      }
      C = a;
    }
    return write(at(C).map(v => out(clamp(v, 0, 1))));
  }
  const apart = (p, q) => {
      const a = lab(p),
        b = lab(q);
      return hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    },
    lum = h => {
      const [r, g, b] = rgb(h).map(lin);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
    contrast = (a, b) => {
      const x = lum(a) + 0.05,
        y = lum(b) + 0.05;
      return x > y ? x / y : y / x;
    };

  /* ---------- partners ---------- */
  const FAR = 0.165,
    GREY = 0.028,
    CLASSIC = [
      ['Red', '#c8202f'],
      ['Gold', '#e2b13c'],
      ['Green', '#1f7a4d'],
      ['Blue', '#2b5c9e'],
      ['Coral', '#ff7a5c'],
    ];
  function mates(c) {
    // second colours that can be seen on c, the calm ones first -> [[name, colour]]
    c = PR.tint(c);
    const [L, C, H] = lch(c),
      o = [],
      add = (name, d) => {
        if (apart(c, d) > FAR && o.every(q => apart(q[1], d) > 0.045)) o.push([name, d]);
      },
      lift = L > 0.62 ? -1 : 1,
      near = L + lift * 0.27;
    add('Light', hex(0.965, min(0.028, C * 0.2), H));
    add('Dark', hex(0.27, min(0.06, C * 0.45), H));
    if (C > GREY) add(lift > 0 ? 'Paler' : 'Deeper', hex(clamp(near, 0.3, 0.93), C * 0.8, H));
    if (C > GREY) {
      const q = L < 0.58 ? 0.82 : 0.45,
        s = max(0.11, C);
      add('Opposite', hex(q, s, H + PI));
      add('Neighbour', hex(q, s, H + 0.62));
      add('Neighbour', hex(q, s, H - 0.62));
      add('Third', hex(q, s, H + TAU / 3));
      add('Third', hex(q, s, H - TAU / 3));
    } else for (const [n, d] of CLASSIC) add(n, d);
    add('Gold', '#e6b94f');
    add('Silver', '#cfd6dc');
    return o;
  }
  const seen = (c, gr) => {
    const o = PR.of(c),
      a = PR.tint(c);
    if (apart(a, gr) > 0.12 || (o && apart(o.d, gr) > 0.26 && apart(a, gr) > 0.03)) return c;
    const [L, C, H] = lch(a),
      q = clear(L, C, H, gr);
    return o ? PR.make(q, apart(q, o.d) > 0.13 ? o.d : mates(q)[0][1], o.p) : q;
  }; // a ribbon that would be lost on this ground, made light or dark enough
  const RULES = [
    ['opposite', 'Opposite'],
    ['near', 'Neighbours'],
    ['three', 'Three-way'],
    ['one', 'One hue'],
    ['soft', 'Soft'],
  ];
  const clear = (L, C, H, gr) => {
    const g = lab(gr)[0],
      up = g < 0.55;
    let c = hex(L, C, H);
    for (let i = 0; i < 16 && apart(c, gr) < FAR; i++)
      c = hex((L = clamp(L + (up ? 0.045 : -0.045), 0.12, 0.985)), C, H);
    if (apart(c, gr) < FAR) {
      L = up ? 0.9 : 0.3;
      c = hex(L, C, H);
    }
    return c;
  }; // the same hue, but light or dark enough to be seen on the ground
  function partners(c, rule, gr) {
    // ribbons for a page that starts from one colour
    c = PR.tint(c);
    let [L, C, H] = lch(c);
    const grey = C < GREY;
    if (grey) H = 0.5;
    const s = max(C, 0.1),
      up = lab(gr)[0] < 0.55,
      pale = clear(up ? 0.95 : 0.9, 0.025, H, gr),
      deep = clear(up ? 0.72 : 0.34, 0.06, H, gr),
      a = grey ? clear(L, C, H, gr) : clear(L, C, H, gr),
      at = (h, l = L, k = s) => clear(clamp(l, 0.4, 0.86), k, h, gr);
    const M =
      rule == 'opposite'
        ? [a, at(H + PI), pale, at(H + PI, L + (L > 0.6 ? -0.2 : 0.2))]
        : rule == 'near'
          ? [a, at(H + 0.6), at(H - 0.6), pale]
          : rule == 'three'
            ? [a, at(H + TAU / 3), at(H - TAU / 3), pale]
            : rule == 'one'
              ? [a, at(H, L + (L > 0.6 ? -0.2 : 0.2)), pale, deep]
              : [
                  clear(0.86, 0.075, H, gr),
                  clear(0.88, 0.075, H + 0.95, gr),
                  clear(0.87, 0.075, H - 0.95, gr),
                  clear(0.95, 0.02, H, gr),
                ];
    return pairs(
      M.filter((c, i) => M.slice(0, i).every(d => apart(c, d) > 0.05)),
      gr,
    );
  }
  const TURNS = ['stripe', 'dots', 'plain', 'line', 'check'];
  function pairs(M, gr) {
    // every ribbon takes its second colour from another one, the one that differs most from it
    let L = M.slice(0, 5);
    for (const d of ['#f7f1e3', '#1c2b33', '#e2b13c', '#c8202f'])
      if (L.length < 3 && apart(d, gr) > FAR && L.every(c => apart(c, d) > 0.05)) L.push(d);
    return L.map((c, i) => {
      const p = TURNS[i % TURNS.length],
        d = L.filter(q => q != c).sort((x, y) => apart(y, c) - apart(x, c))[0];
      return p == 'plain' ? c : PR.make(c, d && apart(d, c) > FAR ? d : mates(c)[0][1], p);
    });
  }

  /* ---------- the colours of a picture ---------- */
  function groups(px, most = 8) {
    // px: red, green, blue, clearness, four numbers a dot -> its main colours, the commonest first: { p: OKLab, n: share, c }
    const N = px.length >> 2,
      step = max(1, floor(N / 5000)),
      P = [];
    for (let i = 0; i < N; i += step) if (px[4 * i + 3] > 127) P.push(fromRgb(px[4 * i], px[4 * i + 1], px[4 * i + 2]));
    if (!P.length) return [];
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2,
      bins = new Map();
    for (const p of P) {
      const k = p.map(v => round(v * 22)).join(),
        b = bins.get(k) || bins.set(k, { n: 0, s: [0, 0, 0] }).get(k);
      b.n++;
      for (let i = 0; i < 3; i++) b.s[i] += p[i];
    }
    const B = [...bins.values()].map(b => ({ n: b.n, p: b.s.map(v => v / b.n) })).sort((a, b) => b.n - a.n);
    let S = [B[0].p];
    while (S.length < most) {
      let best = 0,
        w = null;
      for (const b of B) {
        const q = sqrt(b.n / P.length) * min(...S.map(s => d2(s, b.p)));
        if (q > best) {
          best = q;
          w = b.p;
        }
      }
      if (!w || best < 2e-5) break;
      S.push(w);
    } // each new colour is one that is both common and unlike those already found
    let G = [];
    for (let g = 0; g < 9; g++) {
      G = S.map(() => ({ n: 0, s: [0, 0, 0] }));
      for (const b of B) {
        let k = 0;
        for (let i = 1; i < S.length; i++) if (d2(S[i], b.p) < d2(S[k], b.p)) k = i;
        G[k].n += b.n;
        for (let i = 0; i < 3; i++) G[k].s[i] += b.p[i] * b.n;
      }
      S = G.map((q, i) => (q.n ? q.s.map(v => v / q.n) : S[i]));
    }
    const L = S.map((p, i) => ({ p, n: G[i].n / P.length }))
        .filter(q => q.n > 0.004)
        .sort((a, b) => b.n - a.n),
      M = [];
    for (const q of L) {
      const m = M.find(z => d2(z.p, q.p) < 0.06 ** 2);
      if (m) m.n += q.n;
      else M.push({ ...q });
    }
    return M.map(q => ({ ...q, c: hex(q.p[0], hypot(q.p[1], q.p[2]), atan2(q.p[2], q.p[1])) }));
  }
  function of(px) {
    // the colours of a picture as a ground and ribbons
    const M = groups(px);
    if (!M.length) return { gr: '#103c43', mix: partners('#f3e7c9', 'opposite', '#103c43') };
    const gr = M[0].c;
    const rest = M.slice(1)
      .map(q => ({ c: q.c, w: sqrt(q.n) * (0.05 + hypot(q.p[1], q.p[2]) + 0.25 * abs(q.p[0] - M[0].p[0])) }))
      .filter(q => apart(q.c, gr) > 0.135)
      .sort((a, b) => b.w - a.w)
      .slice(0, 5)
      .map(q => q.c);
    if (rest.length < 2) {
      const lead = rest[0] || gr,
        more = partners(lead, 'opposite', gr)
          .map(PR.tint)
          .filter(c => rest.every(d => apart(c, d) > 0.05));
      rest.push(...more.slice(0, 3 - rest.length));
    }
    return { gr, mix: pairs(rest, gr) };
  }

  /* ---------- the days of feasts: some follow the sun, others the moon ---------- */
  const DAY = 864e5,
    rad = PI / 180;
  function moon(k) {
    // the moment of the k-th new moon since January 2000, or of a full moon at a half; after Meeus, good to a few minutes
    const T = k / 1236.85,
      M = (2.5534 + 29.1053567 * k) * rad,
      m = (201.5643 + 385.81693528 * k) * rad,
      F = (160.7108 + 390.67050284 * k) * rad,
      f = abs(k % 1) > 0.25,
      j =
        2451550.09766 +
        29.530588861 * k +
        15437e-8 * T * T +
        (f ? -0.40614 : -0.4072) * sin(m) +
        (f ? 0.17302 : 0.17241) * sin(M) +
        0.01608 * sin(2 * m) +
        0.01039 * sin(2 * F) +
        0.0074 * sin(m - M) -
        0.00514 * sin(m + M) +
        0.00208 * sin(2 * M);
    return new Date((j - 2440587.5) * DAY);
  }
  const phase = (y, m, d, full, hours = 0) => {
      const from = Date.UTC(y, m - 1, d, 0) - hours * 36e5;
      let k = floor((y + (m - 1) / 12 + d / 365 - 2000) * 12.3685) - 1 + (full ? 0.5 : 0),
        t;
      do t = moon(k++);
      while (t < from);
      return new Date(+t + hours * 36e5);
    },
    noon = t => new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 12),
    plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12),
    on = (y, m, d) => new Date(y, m - 1, d, 12); // the first new or full moon from a day on, by the clock of a place
  const easter = y => {
    const a = y % 19,
      b = floor(y / 100),
      c = y % 100,
      d = floor(b / 4),
      e = b % 4,
      g = floor((8 * b + 13) / 25),
      h = (19 * a + b - d - g + 15) % 30,
      i = floor(c / 4),
      k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = floor((a + 11 * h + 22 * l) / 451),
      n = h + l - 7 * m + 114;
    return on(y, floor(n / 31), (n % 31) + 1);
  };
  const eid = y => {
    let k = 324 + 12 * floor(((y - 2026) * 365.2425) / 354.367 - 1),
      t;
    do {
      t = noon(moon(k));
      k += 12;
    } while (plus(t, 1).getFullYear() < y);
    return plus(t, 1);
  }; // twelve moons make a year of this calendar, whatever the sun does

  /* ---------- themes: a ground, ribbons, a print for the ground and, where it matters, the colour of the outline ---------- */
  const r = s => {
      const [a, d, p] = s.split(' ');
      return p ? `#${a}/#${d}/${p}` : '#' + a;
    },
    theme = (name, gr, mix, gp, more) => ({
      name,
      gr: '#' + gr,
      mix: mix.map(r),
      gp: gp ? gp.replace(' ', '/#') : '',
      ...more,
    });
  const FEASTS = [
    {
      id: 'xmas',
      name: 'Christmas',
      at: y => on(y, 12, 25),
      a: -30,
      b: 1,
      themes: [
        theme(
          'Candy cane',
          '14523f',
          ['fffaf0 d0142c stripe', '2f9e6b fffaf0 snow', 'd0142c fffaf0 edges'],
          'snow 1f6450',
        ),
        theme('Evergreen', 'f6efe0', ['1c5b3f d9b24c leaf', 'b3202c f6efe0 dots', 'd9b24c 7a4a10 line'], 'fir e8ddc6'),
        theme(
          'Nordic knit',
          'b3202c',
          ['fbf4e6 b3202c flake', '1d2b4a fbf4e6 zigzag', 'fbf4e6 1d2b4a diamond'],
          'snow c33a42',
        ),
        theme('Frost', '173a63', ['eaf4fb 3f86bd flake', '8fc7e8 ffffff snow', 'c9d3dc 5b7186 line'], 'flake 24507f'),
        theme(
          'Gingerbread',
          '5b2e1a',
          ['d0894b fff5e6 zigzag', 'fff5e6 d5323e dots', 'd5323e fff5e6 stitch'],
          'dot 6d3c25',
        ),
        theme('Tinsel', '7d1128', ['e8c15a fff3cf cane', '1f7a4d e8c15a star', 'fff3e0 c8202f bars'], 'star 922140'),
      ],
    },
    {
      id: 'newyear',
      name: 'New Year',
      at: y => on(y, 1, 1),
      a: -5,
      b: 4,
      themes: [
        theme(
          'Midnight gold',
          '14161f',
          ['e6b84c 14161f line', 'f5ead0 c58f2a star', 'a57a2c f5ead0 cane'],
          'star 272b3c',
        ),
        theme(
          'Confetti',
          'fbf7ee',
          ['ef476f ffffff dots', '118ab2 ffffff stripe', 'f5b82e a33a1c zigzag', '2aa876 ffffff check'],
          'confetti eadfc9',
        ),
        theme(
          'Fireworks',
          '1a1440',
          ['ff5d8f ffe08a star', '4cc9f0 2f58c9 stripe', 'ffd166 e0457b dots', 'b892ff ffffff line'],
          'star 2c2560',
        ),
      ],
    },
    {
      id: 'lunar',
      name: 'Lunar New Year',
      at: y => noon(phase(y, 1, 21, false, 8)),
      a: -14,
      b: 15,
      themes: [
        theme(
          'Red and gold',
          'a8121c',
          ['f2c14e a8121c line', 'ffe9b8 c4161f flower', 'e8473c ffe08a diamond'],
          'scale b82029',
        ),
        theme(
          'Peach blossom',
          'fbe6e1',
          ['d23c6e ffe3ea flower', '6b4636 d9a57f joint', 'f091a9 ffffff dots'],
          'flower f4d3cd',
        ),
        theme(
          'Lantern night',
          '1b1a3a',
          ['e5322d ffcf5c edges', 'ffcf5c b3161b bars', 'f7efe0 e5322d zigzag'],
          'moon 2c2b56',
        ),
      ],
    },
    {
      id: 'valentine',
      name: "Valentine's Day",
      at: y => on(y, 2, 14),
      a: -9,
      b: 0,
      themes: [
        theme(
          'Red roses',
          '8e1230',
          ['ffe3e6 d11f45 heart', 'f0476a ffe3e6 dots', '4f9a68 e3f2dc leaf'],
          'heart a02242',
        ),
        theme(
          'Sweetheart',
          'ffe6ea',
          ['e2436b ffffff heart', 'ffffff e2436b stripe', 'f28ba6 fff5f7 dots'],
          'heart fad2da',
        ),
      ],
    },
    {
      id: 'eid',
      name: 'Ramadan and Eid',
      at: eid,
      a: -31,
      b: 3,
      themes: [
        theme(
          'Crescent night',
          '10263f',
          ['e3b858 10263f moon', '1f8a86 f5e9c9 star', 'f5e9c9 1f8a86 diamond'],
          'moon 1d3a59',
        ),
        theme(
          'Eid morning',
          'f4efe1',
          ['0f7a6c f4efe1 star', 'd9a441 7a4c0c line', '2c5f8a f4efe1 diamond'],
          'star e5dcc5',
        ),
      ],
    },
    {
      id: 'patrick',
      name: "St Patrick's Day",
      at: y => on(y, 3, 17),
      a: -9,
      b: 0,
      themes: [
        theme('Shamrock', '0b5d3b', ['f3c64f 0b5d3b line', 'e9f5df 2f9e5b leaf', '57b26f 0b4a30 edges'], 'leaf 176d49'),
        theme(
          'Illuminated page',
          'f1e3c2',
          ['1f6b62 f2c14e dots', 'b33a2b f4e0a8 line', 'd9952b 6e2418 diamond', '3a3f7a f1e3c2 zigzag'],
          '',
        ),
      ],
    },
    {
      id: 'easter',
      name: 'Easter',
      at: easter,
      a: -14,
      b: 1,
      themes: [
        theme(
          'Painted eggs',
          'e6f2dc',
          ['ef7fa6 ffffff zigzag', '5aaedb ffffff dots', 'ffc94d b0522a wave', '9a86d6 ffffff stripe'],
          'flower d5e7c8',
        ),
        theme(
          'Tulip field',
          '2f6b3f',
          ['ffd23f c8401f stripe', 'f25c7a ffe3ea edges', 'fff6e0 e2574c flower'],
          'leaf 3b7a4c',
        ),
      ],
    },
    {
      id: 'songkran',
      name: 'Songkran',
      at: y => on(y, 4, 13),
      a: -7,
      b: 3,
      themes: [
        theme(
          'Water play',
          '0b7fae',
          ['ffffff 14a3d4 wave', 'ffd23f e0457b flower', 'ff5a8a ffe9a8 flower', '5fe6c8 0a4f78 stripe'],
          'drop 1b90be',
        ),
        theme(
          'Jasmine and marigold',
          '1f5a3a',
          ['fffdf2 6fae5c flower', 'f7a81b b3480b dots', 'e6485a ffd7d2 leaf'],
          'leaf 2b6b48',
        ),
      ],
    },
    {
      id: 'autumn',
      name: 'Mid-Autumn',
      at: y => plus(noon(phase(y, 9, 8, true, 8)), -1),
      a: -11,
      b: 2,
      themes: [
        theme('Full moon', '1c2a52', ['f4d58d 1c2a52 moon', 'e8743b ffe3b0 bars', '8fb98a 1c2a52 leaf'], 'moon 2b3c6b'),
        theme(
          'Mooncake',
          'f3dfb8',
          ['8a4a1c f0b95a flower', 'c9812f fff0cf dots', '2f6b57 f3dfb8 edges'],
          'scale e8cf9f',
        ),
      ],
    },
    {
      id: 'halloween',
      name: 'Halloween',
      at: y => on(y, 10, 31),
      a: -21,
      b: 0,
      themes: [
        theme(
          'Pumpkin patch',
          '1b1420',
          ['f27b1f 7a2f0c stripe', '8b4cc0 f3e6ff star', '9fd356 1b1420 dots'],
          'moon 2f2438',
        ),
        theme(
          'Ghost story',
          '3a2a57',
          ['f4f0ff 3a2a57 snow', 'ff8c2b 3a1d0f chevron', '7fd1b9 2a1f42 zigzag'],
          'star 4b3a6c',
        ),
      ],
    },
    {
      id: 'diwali',
      name: 'Diwali',
      at: y => noon(new Date(phase(y, 10, 17.5, false, 5.5) - 18 * 36e5)),
      a: -11,
      b: 5,
      themes: [
        theme(
          'Rangoli',
          '6a1452',
          ['ff9f1c c4124f diamond', '2ec4b6 fff3c4 dots', 'ffd23f c2185b flower', 'ff5c8a ffe9a8 zigzag'],
          'flower 7c2263',
        ),
        theme('Oil lamps', '2b1030', ['ffc145 a3300b wave', 'e4572e ffd98a dots', '9b4dca ffe3a3 star'], 'star 421c48'),
      ],
    },
    {
      id: 'krathong',
      name: 'Loy Krathong',
      at: y => noon(phase(y, 10, 31, true, 7)),
      a: -11,
      b: 1,
      themes: [
        theme(
          'Moonlit river',
          '0e2a47',
          ['4c9f5e e9e2a0 leaf', 'f6c945 d2541b flower', 'f3a6c4 ffffff dots'],
          'wave 1c4066',
        ),
        theme(
          'Floating lanterns',
          '2a1a3f',
          ['ffb347 fff1c9 edges', 'ff7a45 ffe08a bars', 'f7e3b5 c2551f line'],
          'star 3d2a58',
        ),
      ],
    },
    {
      id: 'hanukkah',
      name: 'Hanukkah',
      at: y => plus(noon(phase(y, 11, 2.5, false, 2)), 26),
      a: -5,
      b: 8,
      themes: [
        theme(
          'Eight lights',
          '0f2f6b',
          ['f2f6fc 2c6cc4 stripe', '9cc3ee 0f2f6b star', 'e0b64a 0f2f6b line'],
          'star 1f4486',
        ),
      ],
    },
    {
      id: 'every',
      name: 'Everyday',
      themes: [
        theme('Peacock', '103c43', ['f3e7c9', 'ff7a5c', '7fc8c0', 'e3b04b']),
        theme('Lacquer', '8f1d18', ['f3e7c9', 'e3b04b']),
        theme('Night', '17120f', ['e0533a', 'e8b931', '4fa384', '6b8ee0', 'f4ead2']),
        theme('Paper', 'fbf8f0', ['14242b', 'c0392b']),
        theme('Indigo', '1c2350', ['efe6d2', 'f2a65a', '7fb2e5', 'd9739b']),
        theme('Moss', '26361f', ['f1ead0', 'c9d66b', 'e58b4a', '7fb89a']),
        theme('Clay', 'e3bf94', ['4a1f1a', '1f5c5a', 'a63d22']),
        theme('Rose', 'f3dcd8', ['7a1f3d', '2b3a67', 'b3502f', '2f6b5a']),
      ],
    },
    {
      id: 'cloth',
      name: 'Cloths',
      themes: [
        theme('Tartan', '1d3b2a', ['b3202c f3e7c9 edges', '27497d f2c14e line', '2f7a4d 10241a edges'], 'grid 2a4d39'),
        theme('Indigo ikat', '16294d', ['e8eef7 24498c diamond', '4d7bc4 e8eef7 zigzag', 'a9c4ea 3a5fa8 chevron'], ''),
        theme(
          'Pha khao ma',
          'f5ecdc',
          ['b02a37 f5ecdc check', '274b8f f5ecdc check', '2d7a57 f2c14e bars'],
          'check ecdfc8',
        ),
        theme(
          'Benjarong',
          '1b2a5e',
          ['efc04f a3171d flower', '1f8a5f f7e7b0 leaf', 'd8323a f7d774 diamond', 'fbf6e6 1f8a5f dots'],
          'flower 28397a',
        ),
        theme('Kente', '0f4a2c', ['f2b51d 161310 bars', 'd3302a f2b51d zigzag', '161310 f2b51d check'], ''),
        theme('Batik', '3b2216', ['e9d3a5 7a3f1d flower', 'c78538 6e3a18 wave', '3f6b8c e9d3a5 dots'], 'scale 4a2d1f'),
        theme(
          'Sailor stripe',
          '1f3358',
          ['ffffff 4a78b8 bars', 'd8343c ffffff line', '7fa9d6 1f3358 stitch'],
          'wave 2a4270',
        ),
        theme(
          'Tea towel',
          'fbfaf4',
          ['2456a6 fbfaf4 edges', 'fbfaf4 2456a6 stripe', '7ea6da 1d3f7d stitch'],
          'grid e6e6da',
          { edge: '#1d3f7d' },
        ),
      ],
    },
    {
      id: 'birthday',
      name: 'Birthday',
      themes: [
        theme(
          'Balloons',
          '3a2a8c',
          ['ff5a7a ffffff dots', 'ffd23f e0457b stripe', '3dd6c4 3a2a8c star', 'ff9a3d fff1c9 zigzag'],
          'confetti 4c3ba6',
        ),
        theme(
          'Birthday cake',
          'fff0ea',
          ['f0668a ffffff snow', '7a4a34 ffd9c2 wave', '49b6b0 ffffff stripe', 'ffc23d d0563a dots'],
          'confetti f9d9ce',
        ),
      ],
    },
    {
      id: 'wedding',
      name: 'Wedding',
      themes: [
        theme(
          'Ivory and gold',
          'f7f1e6',
          ['c29a42 fffdf7 line', '8b7340 f7e7b6 flower', 'e0cda0 8a6420 stitch'],
          'flower ece1cb',
        ),
        theme(
          'Blush and sage',
          'f6e1dc',
          ['7f9d7c f3f6e8 leaf', 'c8747a ffeeea flower', 'a4555f f6e1dc line'],
          'leaf efd2cb',
        ),
      ],
    },
    {
      id: 'season',
      name: 'Seasons',
      themes: [
        theme(
          'Cherry spring',
          '4a6b57',
          ['ffd3df d9517a flower', 'fff7f0 5c8a6d leaf', 'e87a9b ffffff dots'],
          'flower 56796a',
        ),
        theme(
          'Summer sea',
          '08596b',
          ['ffe3a3 e0713a stripe', '4fd1c5 0c3f4d wave', 'ff7e67 fff2d9 dots'],
          'wave 126a7d',
        ),
        theme(
          'Autumn leaves',
          '4a2417',
          ['e9862a 6b2510 leaf', 'd9b23a 94501c cane', 'b33a1e f3d9a4 stitch'],
          'leaf 5c3021',
        ),
        theme(
          'First snow',
          'dfe9f0',
          ['34597d ffffff snow', 'b3394a ffffff flake', '6d93b3 ffffff stripe'],
          'flake cddce7',
        ),
      ],
    },
  ];
  const days = (id, y) => {
      const f = FEASTS.find(f => f.id == id),
        x = f.at(y);
      return [plus(x, f.a), plus(x, f.b)];
    },
    feastDay = (id, y) => FEASTS.find(f => f.id == id).at(y),
    day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const next = (f, now) => {
    const t = day(now),
      y = t.getFullYear();
    for (const q of [y - 1, y, y + 1, y + 2]) {
      const x = f.at(q),
        b = plus(x, f.b);
      if (b >= t) return { wait: max(0, x - t) / DAY, end: (b - t) / DAY, on: plus(x, f.a) <= t };
    }
    return { wait: 999, end: 999, on: false };
  };
  function order(now = new Date()) {
    // what is on or comes soon, then the sets for any day, then the rest of the year
    const L = FEASTS.filter(f => f.at)
        .map(f => ({ f, n: next(f, now) }))
        .sort((a, b) => round(a.n.wait) - round(b.n.wait) || a.n.end - b.n.end),
      soon = L.filter(q => q.n.wait < 70).slice(0, 5);
    return [...soon.map(q => q.f), ...FEASTS.filter(f => !f.at), ...L.filter(q => !soon.includes(q)).map(q => q.f)];
  }
  const season = (now = new Date()) => {
    const f = order(now)[0];
    return f && f.at && next(f, now).on ? f : null;
  };
  const hush = (gr, k = 1) => {
    const [L, C, H] = lch(gr),
      up = L < 0.62;
    return hex(L + (up ? 0.062 : -0.05) * k, C, H);
  }; // the colour of a print that stays behind the drawing
  const O = {
    hex,
    lch,
    lab,
    lum,
    contrast,
    apart,
    mates,
    seen,
    partners,
    RULES,
    of,
    groups,
    fromRgb,
    FEASTS,
    order,
    season,
    days,
    feastDay,
    hush,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Colour = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
