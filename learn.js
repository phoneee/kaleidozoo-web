/* The lessons: the mathematics behind every instrument, each with a live figure. Wherever there is a formula the result is
   found twice, once from the formula and once on the drawing, so the page checks itself. */
'use strict';
{
  const K = Knot,
    SF = Surface,
    P3 = Paint,
    CV = Curves,
    FL = Fills,
    { INS, alternate } = Instruments,
    TAU = 2 * Math.PI,
    C = 40,
    { min, max, abs, round, floor, hypot, cos, sin, atan2, PI } = Math,
    $ = i => document.getElementById(i),
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const book = $('book'),
    cv = $('fc'),
    cx = cv.getContext('2d'),
    layer = document.createElement('canvas');
  const HOT = '#ff7a5c',
    INK = '#f3e7c9',
    DIM = '#8fb3b0',
    GOLD = '#ffd166',
    BG = '#103c43',
    COLS = ['#f3e7c9', '#7fc8c0', '#e3b04b', '#c3a5ea', '#8fb6f2', '#a8d17d', '#eaa3bd', '#d8b592', '#5fa8a0', '#fff'],
    BAND = ['#e0533a', '#e8b931', '#4fa384', '#6b8ee0', '#f4ead2'];
  const st = (w = 0.3, colors = COLS) => ({ w, b: 0.05, g: 0.05, colors, ink: '#081e22', bg: BG });
  const V = x => `<var>${x}</var>`,
    eq = (...L) => `<div class="eq">${L.map(l => `<p>${l}</p>`).join('')}</div>`,
    frac = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`,
    more = (t, h) => `<details><summary>${t}</summary>${h}</details>`,
    sup = (a, b) => `${a}<sup>${b}</sup>`,
    neg = x => String(x).replace('-', '−'),
    s_ = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`;
  const zero = (z, v) => (z && +v == 0 ? z : neg(v)),
    slide = (k, t, a, b, v, s = 1, z = '') =>
      `<label class="sl"><span>${t}</span><input type="range" data-k="${k}" data-z="${z}" min="${a}" max="${b}" step="${s}" value="${v}"><output>${zero(z, v)}</output></label>`,
    tick = (k, t, v) => `<label class="ck"><input type="checkbox" data-k="${k}"${v ? ' checked' : ''}> ${t}</label>`,
    pick = (k, L, v) =>
      `<div class="${L.length > 4 ? 'wrap' : 'seg'}" role="group">${L.map(([a, t]) => `<button type="button" data-p="${k}" data-v="${a}" aria-pressed="${a == v}">${t}</button>`).join('')}</div>`,
    act = (k, t) => `<button type="button" data-a="${k}">${t}</button>`;
  const both = (f, n, what = 'The formula gives') =>
    `<p class="ok">${what} ${s_(f, 'strand')}. Following them by hand gives ${n}${f == n ? '.' : ', which does not agree.'}</p>`;
  const weave = (objects, o = {}) => K.weave({ cell: C, objects, ...o }),
    cord = (pts, o) => ({ mode: 'line', n: 1, closed: true, pts, ...o });

  /* ---------- a small board of dots whose links can be switched on and off ---------- */
  function board(p, q, off) {
    const P = K.panel(p, q, C);
    return { pts: P.pts, all: P.E, on: P.E.map((_, i) => !off.includes(i)) };
  }
  const linked = s => ({ mode: 'graph', pts: s.b.pts, E: s.b.all.filter((_, i) => s.b.on[i]) });
  const nearest = (L, p, r = 22) => {
    let b = -1,
      d = r;
    L.forEach((m, i) => {
      const q = hypot(m[0] - p[0], m[1] - p[1]);
      if (q < d) {
        d = q;
        b = i;
      }
    });
    return b;
  };
  const mids = b => b.all.map(([i, j]) => [(b.pts[i][0] + b.pts[j][0]) / 2, (b.pts[i][1] + b.pts[j][1]) / 2]);
  function dots(c, s, names) {
    const used = new Set(s.b.all.filter((_, i) => s.b.on[i]).flat());
    c.setLineDash([2, 6]);
    c.strokeStyle = DIM;
    c.lineWidth = 1.4;
    c.beginPath();
    s.b.all.forEach(([i, j], n) => {
      if (!s.b.on[n]) {
        c.moveTo(...s.b.pts[i]);
        c.lineTo(...s.b.pts[j]);
      }
    });
    c.stroke();
    c.setLineDash([]);
    s.b.pts.forEach((p, i) => {
      c.beginPath();
      c.arc(p[0], p[1], used.has(i) ? (names ? 8 : 4.2) : 3, 0, TAU);
      c.fillStyle = used.has(i) ? HOT : DIM;
      c.fill();
      if (names && used.has(i)) label(c, p, names(i), '#2b0d06', 11);
    });
  }
  function links(c, g) {
    c.strokeStyle = HOT;
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.beginPath();
    for (const e of g.E) {
      if (e.hub || e.ghost) continue;
      const a = g.V[e.a],
        b = g.V[e.b];
      c.moveTo(...a);
      c.lineTo(...e.m);
      c.lineTo(...b);
    }
    c.stroke();
  }
  function label(c, p, t, col, size = 13) {
    c.font = `600 ${size}px "IBM Plex Sans",sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = col;
    c.fillText(t, p[0], p[1] + size * 0.06);
  }
  function pill(c, p, t, bg, fg, size = 12) {
    c.font = `600 ${size}px "IBM Plex Sans",sans-serif`;
    const w = c.measureText(t).width + size * 0.9,
      h = size * 1.55;
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(p[0] - w / 2, p[1] - h / 2, w, h, h / 2);
    c.fill();
    label(c, p, t, fg, size);
  }
  const areaPath = k => {
    const P = new Path2D();
    for (const s of k.strands) {
      s.pts.forEach((p, i) => (i ? P.lineTo(...p) : P.moveTo(...p)));
      P.closePath();
    }
    return P;
  };
  const euclid = (a, b) => {
    let [x, y] = [max(a, b), min(a, b)];
    const L = [];
    while (y) {
      L.push(`${x} = ${floor(x / y)} × ${y}${x % y ? ` + ${x % y}` : ''}`);
      [x, y] = [y, x % y];
    }
    return [L, x];
  };
  const poly = (n, f) => Array.from({ length: n }, (_, i) => f((i * TAU) / n)),
    lenOf = P =>
      P.reduce((a, p, i) => {
        const q = P[(i + 1) % P.length];
        return a + hypot(q[0] - p[0], q[1] - p[1]);
      }, 0),
    areaOf = P =>
      abs(
        P.reduce((a, p, i) => {
          const q = P[(i + 1) % P.length];
          return a + p[0] * q[1] - q[0] * p[1];
        }, 0) / 2,
      );
  const SCRAWL = [
    [-160, 40],
    [-90, -100],
    [30, -70],
    [90, 40],
    [10, 110],
    [-80, 50],
    [-40, -60],
    [80, -110],
    [165, -10],
    [90, 100],
    [-30, 20],
    [-120, -20],
    [-150, 100],
    [-40, 130],
    [60, 10],
    [150, 80],
    [40, 140],
  ];
  const PEAR = [
    [-6, -150],
    [44, -128],
    [58, -70],
    [96, -10],
    [138, 60],
    [104, 132],
    [14, 150],
    [-84, 138],
    [-142, 74],
    [-104, 0],
    [-66, -66],
    [-54, -126],
  ];
  const onStrand = (s, l) => {
    l = ((l % s.len) + s.len) % s.len;
    let i = 1;
    while (i < s.cum.length - 1 && s.cum[i] < l) i++;
    const a = s.pts[i - 1],
      b = s.pts[i],
      t = (l - s.cum[i - 1]) / (s.cum[i] - s.cum[i - 1] || 1),
      d = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] };
  };

  /* ---------- weaves on curved surfaces and knots in space, as figures that can be dragged ---------- */
  const RD = 200,
    RS = 168,
    START = {
      ball: SF.mul(SF.move(1, 0.5, 0.9), SF.spin(1, 0.3)),
      torus: SF.move(1, 0.9, TAU / 4),
      eight: SF.move(1, 0.45, 1.9),
      vase: SF.move(1, 0.3, -TAU / 4),
      knot: SF.move(1, 0.42, 1.1),
    };
  function figure3(pic, M, look = {}) {
    // a picture made by an instrument -> what the page needs to paint it
    const s = st(look.w || 0.42, look.colors || BAND);
    if (pic.kind == 'space') {
      const sp =
          pic.sp ||
          (pic.sp = P3.space(pic.strands, {
            ball: pic.ball,
            unit: pic.unit,
            lift: pic.lift,
            solid: pic.solid,
            faces: pic.faces,
            keep: true,
          })),
        r =
          pic.rad ||
          (pic.rad =
            max(...pic.strands.flatMap(t => t.pts.map(p => hypot(p[0], p[1], p[2])))) * RS * 1.09 +
            RS * pic.unit * 0.25);
      return { pic, M, box: [-r, -r, r, r], on: l => P3.paintSpace(l, P3.view(sp, M, s, RS, null, { bg: BG })) };
    }
    const R = pic.k
        ? RD
        : pic.zoom || (pic.zoom = RD / max(...pic.strands.flatMap(t => t.pts.map(p => max(abs(p[0]), abs(p[1])))))),
      key = M.flat().join() + s.w;
    if (pic.key != key) {
      pic.key = key;
      pic.bands = P3.sheet(pic.strands, M, { k: pic.k, R, unit: pic.unit, st: s, px: 2 * (devicePixelRatio || 1) });
    }
    return {
      pic,
      M,
      box: pic.k ? [-RD - 2, -RD - 2, RD + 2, RD + 2] : pic.bands.box,
      on: (l, px) => P3.paintBands(l, pic.bands, null, px),
      rim: !!pic.k,
    };
  }
  const spin = {
    // dragging turns a solid and travels through the hyperbolic plane
    down: (p, s, r) => {
      if (!r.M) return false;
      s.from = p;
      s.M0 = r.M;
      return true;
    },
    move: (p, s, r) => {
      if (!s.from) return;
      const d = [p[0] - s.from[0], p[1] - s.from[1]];
      s.M =
        r.pic.kind == 'space'
          ? SF.mul(SF.move(1, hypot(...d) / RS, atan2(d[1], d[0])), s.M0)
          : r.pic.k
            ? SF.mul(
                SF.carry(
                  ...[s.from, p].map(q => {
                    const l = hypot(...q) / RD,
                      m = min(l, 0.95) / (l || 1) / RD;
                    return [q[0] * m, q[1] * m];
                  }),
                ),
                s.M0,
              )
            : s.M0;
      return true;
    },
    up: s => {
      s.from = null;
      return true;
    },
  };
  const seen = new Map(),
    once = (key, make) => {
      if (!seen.has(key)) {
        seen.set(key, make());
        if (seen.size > 24) seen.delete(seen.keys().next().value);
      }
      return seen.get(key);
    };

  /* ---------- the chapters: go(s) -> [instrument, settings, look] opens the same thing in the lab ---------- */
  const nth = nav => CH.find(c => c.nav == nav),
    CH = [
      {
        group: 'Knots on a flat page',
        nav: 'From graph to knot',
        t: 'Every graph is a knot',
        lead: 'Tap between two dots to add or remove a link, and watch the knot follow.',
        init: () => ({ b: board(4, 5, [2, 5, 11, 14, 21, 24, 29]), show: true }),
        ctl: s =>
          tick('show', 'Show the graph over the knot', s.show) +
          `<div class="two">${act('fill', 'All the links')}${act('dice', 'Random graph')}</div>`,
        act: (a, s) => {
          s.b.on = a == 'fill' ? s.b.on.map(() => true) : s.b.on.map(() => Math.random() < 0.66);
          if (!s.b.on.some(Boolean)) s.b.on[0] = true;
        },
        draw: s => {
          const k = weave([linked(s)]);
          return {
            k,
            cell: C,
            box: [-108, -88, 108, 88],
            over: c => {
              if (s.show) links(c, k.graph);
              dots(c, s);
            },
          };
        },
        tap: (p, s) => {
          const i = nearest(mids(s.b), p);
          if (i < 0) return false;
          s.b.on[i] = !s.b.on[i];
          return true;
        },
        live: (s, { k }) => {
          const n = K.tally(k.graph);
          return `<p>${V('V')} = ${n.V} corners, ${V('E')} = ${n.E} links, ${V('F')} = ${n.F} faces</p><p>${V('V')} − ${V('E')} + ${V('F')} = ${n.V - n.E + n.F}${n.C > 1 ? ` (the graph is in ${n.C} pieces, so this is 1 + ${n.C})` : ''}</p><p class="ok">${k.crossings.length} crossings, one for each link, and ${n.V + n.F} regions in the drawing</p>`;
        },
        say: () => `<p>Put a crossing in the middle of every link. From each crossing, let the strands run beside the link to its end, round the dot and on to the next link. Do that for every link and the knot is complete. Mathematicians call this drawing the medial graph.</p>
<p>A strand always comes back to where it began. Every crossing has four ways in and out, and a strand that comes in leaves straight across. Each step has exactly one step before it, so a walk among finitely many crossings can only end by returning to its first step.</p>
${eq(`crossings = ${V('E')}`, `regions = ${V('V')} + ${V('F')} = ${V('E')} + 2`)}<p class="dim">Euler: ${V('V')} − ${V('E')} + ${V('F')} = 2 when the graph is in one piece and the outside counts as a face.</p>
${more('Why this reaches every flat Celtic knot', `<p>It works backwards too. Take any knot drawing that goes over and under in turn, shade every other region, put a dot in each shaded region and draw a link through every crossing. The graph is back.</p><p>Gross and Tucker proved that every alternating knot can be drawn as a Celtic design on a grid. So all the methods that draw on a flat page and alternate reach the same knots. They differ in what you feed them and in how the lines look.</p>`)}`,
        go: s => ['draw', { o: [linked(s)] }],
      },

      {
        nav: 'Over and under',
        t: 'Over, then under, always works',
        lead: 'Move the slider to walk along the strand. Watch which side the shaded region is on.',
        init: () => ({ sh: 'tre', at: 6, flip: false }),
        ctl: s =>
          pick(
            'sh',
            [
              ['tre', 'Trefoil'],
              ['pan', 'Mat'],
              ['own', 'Scribble'],
            ],
            s.sh,
          ) +
          slide('at', 'Walk along it', 0, 400, s.at) +
          tick('flip', 'Swap over and under everywhere', s.flip),
        draw: s => {
          const cell = s.sh == 'pan' ? C : 44,
            k =
              s.sh == 'tre'
                ? weave(K.ring(2, 3, 130, 0), { cell })
                : s.sh == 'pan'
                  ? weave([K.panel(3, 4, C)])
                  : weave([cord(SCRAWL)], { cell: 34 });
          if (s.flip) {
            k.strands.forEach(t => t.passes.forEach(p => (p.over = !p.over)));
            k.crossings.forEach(x => ([x.over, x.under] = [x.under, x.over]));
          }
          const S = k.strands.reduce((a, b) => (b.len > a.len ? b : a)),
            P = areaPath(k),
            z = (s.at / 400) * S.len,
            at = l => onStrand(S, l);
          let i = S.passes.findIndex(p => p.s > z + 1e-6);
          if (i < 0) i = 0;
          const next = S.passes[i],
            back = S.passes[(i + S.passes.length - 1) % S.passes.length],
            w = at(z),
            probe = at(next.s - ((((next.s - back.s) % S.len) + S.len) % S.len || S.len) / 2),
            r = 1.5,
            odd = (m => {
              cx.save();
              cx.setTransform(1, 0, 0, 1, 0, 0);
              const o = cx.isPointInPath(P, m[0], m[1], 'evenodd');
              cx.restore();
              return o;
            })([probe.p[0] + probe.d[1] * r, probe.p[1] - probe.d[0] * r]); // d turned to the walker's left on a screen whose y runs down
          return {
            k,
            cell: s.sh == 'own' ? 34 : cell,
            shade: P,
            seq: S.passes,
            i,
            left: odd,
            over: c => {
              const x = k.crossings[next.x].p;
              c.strokeStyle = HOT;
              c.lineWidth = 2.5;
              c.beginPath();
              c.arc(x[0], x[1], 15, 0, TAU);
              c.stroke();
              pill(c, [x[0], x[1] - 27], next.over ? 'over' : 'under', HOT, '#2b0d06');
              c.save();
              c.translate(...w.p);
              c.rotate(atan2(w.d[1], w.d[0]));
              c.fillStyle = HOT;
              c.strokeStyle = '#2b0d06';
              c.lineWidth = 1.5;
              c.beginPath();
              c.moveTo(13, 0);
              c.lineTo(-7, -9);
              c.lineTo(-3, 0);
              c.lineTo(-7, 9);
              c.closePath();
              c.fill();
              c.stroke();
              c.restore();
            },
          };
        },
        live: (s, r) =>
          `<p>${s.flip ? 'The rule is reversed. ' : ''}Before the next crossing the shaded region is on the ${r.left ? 'left' : 'right'}, so the strand goes ${r.seq[r.i].over ? 'over' : 'under'}.</p><p class="seq">${r.seq
            .slice(0, 24)
            .map((p, i) => `<span${i == r.i ? ' class="on"' : ''}>${p.over ? 'over' : 'under'}</span>`)
            .join(' ')}${r.seq.length > 24 ? ' …' : ''}</p>`,
        say: () => `<p>Stand in any region and count how many strands you cross on the way out of the drawing. Shade the region if the number is odd and leave it clear if it is even. Crossing one strand changes the number by one, so neighbours always differ.</p>
${eq('shade of a region = strands crossed on the way out, mod 2')}
<p>Now the rule. Walk towards a crossing. Go over if the shaded region is on your left, and under if it is on your right. Past the crossing the shaded region has changed sides, so the next one comes out the other way without anyone keeping count.</p>
<p>Two strands that meet see the shaded region on opposite sides, so they never both want to be on top. Reverse the rule everywhere and you get the mirror image of the knot.</p>
${more('Why odd or even does not depend on the way out', '<p>Two ways out join up into one closed loop, and two closed loops in the plane cross an even number of times, because whatever goes in must come out again. So the two counts differ by an even number, and both are odd or both are even.</p>')}`,
        go: s => [
          'draw',
          s.sh == 'tre'
            ? { o: K.ring(2, 3, 260, 0) }
            : s.sh == 'pan'
              ? { o: [K.panel(3, 4, C)] }
              : { o: [cord(SCRAWL.map(p => [p[0] * 1.7, p[1] * 1.7]))] },
        ],
      },

      {
        nav: 'Mats',
        t: 'A mat and its greatest common divisor',
        lead: 'Change the rows and columns, then count the colours.',
        init: () => ({ p: 4, q: 6, n: 0, ball: false }),
        ctl: s =>
          slide('p', 'Rows <var>p</var>', 1, 9, s.p) +
          slide('q', 'Columns <var>q</var>', 2, 13, s.q) +
          slide('n', 'Border <var>n</var>', 0, 4, s.n, 1, 'none') +
          tick('ball', 'Show it as a billiard table', s.ball),
        draw: s => {
          const { p, q, n } = s,
            k = weave([K.panel(p, q, C, 0, 0, n)]),
            W = q * C,
            H = p * C,
            cut = n && 2 * n < min(p, q);
          return {
            k,
            cell: C,
            cut,
            hide: s.ball,
            over: s.ball
              ? c => {
                  c.strokeStyle = '#4d8086';
                  c.fillStyle = '#0b2e34';
                  c.lineWidth = 4;
                  c.lineJoin = 'round';
                  c.fillRect(-W / 2, -H / 2, W, H);
                  c.strokeRect(-W / 2, -H / 2, W, H);
                  if (cut) {
                    const z = [-W / 2 + n * C, -H / 2 + n * C, W - 2 * n * C, H - 2 * n * C];
                    c.fillStyle = BG;
                    c.fillRect(...z);
                    c.strokeRect(...z);
                  }
                  K.table(p, q, n).forEach((T, j) => {
                    c.strokeStyle = COLS[j % COLS.length];
                    c.beginPath();
                    T.forEach(v => c.lineTo(v[0] * C - W / 2, v[1] * C - H / 2));
                    c.closePath();
                    c.stroke();
                  });
                  c.fillStyle = HOT;
                  for (const x of k.crossings) {
                    c.beginPath();
                    c.arc(x.p[0], x.p[1], 3, 0, TAU);
                    c.fill();
                  }
                }
              : null,
            box: [-W / 2 - 6, -H / 2 - 6, W / 2 + 6, H / 2 + 6],
          };
        },
        live: (s, { k, cut }) => {
          const { p, q, n } = s,
            d = abs(p - q),
            h = K.gcd(d, n),
            [L, g] = euclid(p, q);
          return cut
            ? `<p>The border is ${n} wide, |${p} − ${q}| = ${d}, and gcd(${d}, ${n}) = ${h}</p>${both(2 * h, k.strands.length)}<p>${k.crossings.length} crossings</p>`
            : `<p>Euclid’s steps: ${L.join(', ')}. The greatest common divisor is ${g}.</p>${both(g, k.strands.length)}<p>Crossings: 2 · ${p} · ${q} − ${p} − ${q} = ${2 * p * q - p - q}, and ${k.crossings.length} in the drawing</p>${n ? `<p class="dim">A border of ${n} already fills the whole mat, so no hole is left.</p>` : ''}`;
        },
        say: () => `<p>A mat with ${V('p')} rows and ${V('q')} columns of dots is woven from as many closed strands as the greatest common divisor of the two numbers. For a single strand, choose ${V('p')} and ${V('q')} with no common factor.</p>
${eq(`strands = gcd(${V('p')}, ${V('q')})`, `crossings = 2${V('pq')} − ${V('p')} − ${V('q')}`)}
${more(
  'Proof with a billiard ball',
  `<p>Think of a strand as a ball that runs at 45 degrees on a table ${V('q')} wide and ${V('p')} high. One step moves it one place sideways and one place up or down. It always bounces halfway between two corners, so it never runs into a corner and never turns back.</p>
<ol><li>The ball is back at its start, going the same way, when the number of steps is a multiple of both 2${V('q')} and 2${V('p')}. That first happens after 2 · lcm(${V('p')}, ${V('q')}) steps.</li><li>It touches the left or right wall every ${V('q')} steps, so one round touches them 2 · lcm / ${V('q')} times, which is 2${V('p')} / gcd.</li><li>Those two walls have 2${V('p')} places to touch, each used by one strand once. So there are 2${V('p')} ÷ (2${V('p')} / gcd) = gcd strands.</li></ol>`,
)}
${more('With a hole in the middle', `${eq(`strands = 2 · gcd(|${V('p')} − ${V('q')}|, ${V('n')})`)}<p>${V('n')} is the width of the border in rows. The formula comes from Fisher and Mellor. A square border has |${V('p')} − ${V('q')}| = 0 and so always takes 2${V('n')} strands.</p>`)}`,
        go: s => ['draw', { o: [K.panel(s.p, s.q, C, 0, 0, s.n)] }],
      },

      {
        nav: 'Rings',
        t: 'A ring from one polar equation',
        lead: 'Choose the number of layers and of petals. The trefoil has 2 layers and 3 petals.',
        init: () => ({ n: 3, L: 8 }),
        ctl: s => slide('n', 'Layers <var>n</var>', 2, 8, s.n) + slide('L', 'Petals <var>L</var>', 3, 20, s.L),
        draw: s => {
          const cell = K.ringCell(s.n, s.L, 230);
          return { k: weave(K.ring(s.n, s.L, 230), { cell }), cell };
        },
        live: (s, { k }) =>
          `${both(K.gcd(s.n, s.L), k.strands.length, `gcd(${s.n}, ${s.L}) gives`)}<p>Crossings: ${s.L} · (${s.n} − 1) = ${s.L * (s.n - 1)}, and ${k.crossings.length} in the drawing</p>`,
        say: () => `<p>Let a point travel ${V('n')} times round a centre while it swings in and out ${V('L')} times. Its track crosses itself into a ring of ${V('n')} layers. If the two numbers share the factor ${V('g')}, the point is home ${V('g')} times sooner, and it takes ${V('g')} strands, each turned a little further, to fill in every petal.</p>
${eq(`${V('r')}(${V('θ')}) = ${V('R')} · ${V('e')}<sup>${V('a')} · ${V('w')}(${V('L')}${V('θ')} / ${V('n')})</sup>, &nbsp;0 ≤ ${V('θ')} ≤ 2π${V('n')} / ${V('g')}`, `${V('w')}(${V('u')}) = arcsin(${V('k')} cos ${V('u')}) / arcsin ${V('k')}`, `strands = ${V('g')} = gcd(${V('n')}, ${V('L')})`, `crossings = ${V('L')}(${V('n')} − 1)`)}
<p class="dim">${V('w')} is a wave with an adjustable shape: a cosine when ${V('k')} is near 0, a triangle when it is near 1, which spreads the crossings more evenly over many layers. The exponential keeps the inner petals as round as the outer ones.</p>
${more('Why there are L(n − 1) crossings', `<p>A line drawn outwards from the centre passes ${V('n')} layers of strand. Between them are ${V('n')} − 1 seams, and each seam has one crossing for every petal.</p>`)}`,
        go: s => ['draw', { o: K.ring(s.n, s.L, 300), cell: K.ringCell(s.n, s.L, 300) }],
      },

      {
        nav: 'Scribbles',
        t: 'Any closed line can be woven',
        lead: 'Draw a line that runs over itself; its ends are joined for you. Then tap a crossing to see the way round until the line comes back to it.',
        init: () => ({ pts: SCRAWL, x: 0, raw: null }),
        ctl: () => act('back', 'Back to the example'),
        act: (a, s) => {
          s.pts = SCRAWL;
          s.x = 0;
        },
        draw: s => {
          const k = weave([cord(s.pts)], { cell: 34 }),
            S = k.strands[0],
            no = new Map();
          if (S)
            S.passes.forEach(p => {
              if (!no.has(p.x)) no.set(p.x, no.size + 1);
            });
          const x = S && S.passes.length ? [...no.keys()][min(s.x, no.size - 1)] : -1,
            v = x < 0 ? [] : S.passes.map((p, i) => (p.x == x ? i : -1)).filter(i => i >= 0);
          let loop = null;
          if (v.length == 2) {
            loop = new Path2D();
            for (let i = S.passes[v[0]].i; i <= S.passes[v[1]].i; i++) loop.lineTo(...S.pts[i]);
          }
          return {
            k,
            cell: 34,
            box: [-190, -160, 190, 170],
            S,
            no,
            v,
            x,
            raw: s.raw,
            hide: !!s.raw,
            over: c => {
              if (s.raw) {
                c.strokeStyle = HOT;
                c.lineWidth = 3;
                c.lineJoin = c.lineCap = 'round';
                c.beginPath();
                s.raw.forEach(p => c.lineTo(...p));
                c.stroke();
                return;
              }
              if (loop) {
                c.strokeStyle = HOT;
                c.lineWidth = 3;
                c.lineJoin = 'round';
                c.stroke(loop);
              }
              for (const [i, n] of no) {
                const p = k.crossings[i].p;
                c.beginPath();
                c.arc(p[0], p[1], 9, 0, TAU);
                c.fillStyle = i == x ? HOT : '#0b2e34';
                c.fill();
                c.lineWidth = 1.2;
                c.strokeStyle = i == x ? '#2b0d06' : INK;
                c.stroke();
                label(c, p, n, i == x ? '#2b0d06' : INK, 11);
              }
            },
          };
        },
        down: (p, s, r) => {
          const i = nearest(
            [...r.no.keys()].map(i => r.k.crossings[i].p),
            p,
            13,
          );
          if (i >= 0) {
            s.x = i;
            return true;
          }
          s.raw = [p];
          return true;
        },
        move: (p, s) => {
          if (s.raw) {
            s.raw.push(p);
            return true;
          }
        },
        up: s => {
          if (!s.raw) return;
          const L = s.raw.reduce((a, p, i) => (i ? a + hypot(p[0] - s.raw[i - 1][0], p[1] - s.raw[i - 1][1]) : 0), 0);
          if (L > 120) {
            s.pts = K.fit(s.raw).pts;
            s.x = 0;
          }
          s.raw = null;
          return true;
        },
        live: (s, r) =>
          r.raw
            ? ''
            : r.v.length < 2
              ? '<p>This line does not cross itself. Try one that runs over its own track.</p>'
              : `<p class="seq">${r.S.passes
                  .slice(0, 44)
                  .map(
                    (p, i) =>
                      `<span class="${i == r.v[0] || i == r.v[1] ? 'on' : i > r.v[0] && i < r.v[1] ? 'mid' : ''}${p.over ? '' : ' un'}">${r.no.get(p.x)}</span>`,
                  )
                  .join(
                    ' ',
                  )}${r.S.passes.length > 44 ? ' …' : ''}</p><p class="ok">From crossing ${r.no.get(r.x)} back to crossing ${r.no.get(r.x)} the line passes ${s_(r.v[1] - r.v[0] - 1, 'crossing')}, an ${(r.v[1] - r.v[0] - 1) % 2 ? 'odd' : 'even'} number</p><p class="dim">Underlined numbers go under, the others over.</p>`,
        say: () => `<p>This time there is no graph. The line you draw is the string itself, and it crosses wherever it runs over itself. Gauss noticed that between the two visits to any crossing the line always passes an even number of crossings.</p>
<p>So if you go over, under, over, under all the way along, the first and second visit to the same crossing fall on different turns. If the first goes over, the second goes under, exactly as needed.</p>
${eq('crossings passed before coming back to the same one = even')}
${more('Proof', `<p>Cut the line at that crossing and join it up the other way. That gives two closed loops, ${V('A')} and ${V('B')}, which touch there without crossing. Walk along ${V('A')} and write down every crossing you pass.</p><ol><li>Where ${V('A')} crosses itself, the crossing is written twice. Together that is an even number.</li><li>Where ${V('A')} crosses ${V('B')}, it is written once. But two closed loops cross an even number of times, because whatever goes in must come out.</li><li>Even plus even is even.</li></ol>`)}`,
        go: s => ['draw', { o: [cord(s.pts.map(p => [p[0] * 1.7, p[1] * 1.7]))] }],
      },

      {
        nav: 'Painted shapes',
        t: 'A net for any shape',
        lead: 'Draw a closed shape of your own. Then move the slider and see how the Organic brush fills it.',
        init: () => ({ pts: PEAR, step: 5, raw: null }),
        ctl: s => slide('step', 'Step', 1, 5, s.step) + act('back', 'Back to the example'),
        act: (a, s) => {
          s.pts = PEAR;
        },
        draw: s => {
          const c = 30,
            w = once('sown' + JSON.stringify(s.pts), () => K.sown({ pts: s.pts, closed: true }, c)),
            k = weave([{ mode: 'area', closed: true, pat: 'free', pts: s.pts }], { cell: c }),
            show = s.step > 4 && !s.raw;
          return {
            k,
            cell: c,
            box: [-190, -170, 190, 170],
            net: w,
            raw: s.raw,
            hide: !show,
            over: x => {
              if (s.raw) {
                x.strokeStyle = HOT;
                x.lineWidth = 3;
                x.lineJoin = x.lineCap = 'round';
                x.beginPath();
                s.raw.forEach(p => x.lineTo(...p));
                x.stroke();
                return;
              }
              if (!w || show) return;
              const D = w.dots,
                path = (L, P) => {
                  x.beginPath();
                  for (const f of L) {
                    f.forEach((v, i) => (i ? x.lineTo(...P[v]) : x.moveTo(...P[v])));
                    if (f.length > 2) x.closePath();
                  }
                };
              x.lineJoin = 'round';
              x.strokeStyle = DIM;
              x.lineWidth = 2;
              x.beginPath();
              K.outline({ pts: s.pts, closed: true }).forEach(p => x.lineTo(...p));
              x.closePath();
              x.stroke();
              if (s.step == 2) {
                path(w.tris, D);
                x.strokeStyle = HOT;
                x.lineWidth = 1.3;
                x.stroke();
              }
              if (s.step == 3) {
                path(
                  w.cells.filter(f => f.length == 4),
                  D,
                );
                x.fillStyle = '#7fc8c033';
                x.fill();
                path(w.cells, D);
                x.strokeStyle = HOT;
                x.lineWidth = 1.6;
                x.stroke();
              }
              if (s.step == 4) {
                path(w.E, w.at);
                x.strokeStyle = HOT;
                x.lineWidth = 1.8;
                x.stroke();
                x.fillStyle = INK;
                for (const [a, b] of w.E) {
                  x.beginPath();
                  x.arc((w.at[a][0] + w.at[b][0]) / 2, (w.at[a][1] + w.at[b][1]) / 2, 2.6, 0, TAU);
                  x.fill();
                }
              }
              if (s.step < 4) {
                x.fillStyle = HOT;
                for (const p of D) {
                  x.beginPath();
                  x.arc(p[0], p[1], 4, 0, TAU);
                  x.fill();
                }
              }
            },
          };
        },
        down: (p, s) => {
          s.raw = [p];
          return true;
        },
        move: (p, s) => {
          if (s.raw) {
            s.raw.push(p);
            return true;
          }
        },
        up: s => {
          if (!s.raw) return;
          const f = K.fit(s.raw),
            b = f.pts;
          s.raw = null;
          if (b.length > 4 && areaOf(b) > 9000) s.pts = b.map(p => p.slice());
          return true;
        },
        live: (s, { net: w, k, raw }) => {
          if (raw || !w) return '';
          const four = w.cells.filter(f => f.length == 4).length,
            V_ = w.V.length,
            E = w.E.length;
          return [
            '',
            `<p>${s_(w.dots.length, 'dot')} in rows that follow the outline</p>`,
            `<p>${s_(w.tris.length, 'triangle')}. No circle through the corners of one has another dot inside.</p>`,
            `<p>${s_(four, 'cell')} with four sides, ${s_(w.cells.length - four, 'triangle')} left over</p>`,
            `<p>${V('V')} − ${V('E')} + ${V('F')} = ${V_} − ${E} + ${w.faces} = ${V_ - E + w.faces}</p><p class="dim">For a shape without a hole it is always 1.</p>`,
            `<p class="ok">${E} links in the net, ${s_(k.crossings.length, 'crossing')} in the cloth${E == k.crossings.length ? '.' : ', which does not agree.'}</p><p>${s_(k.strands.length, 'strand')}</p>`,
          ][s.step];
        },
        say: () => `<p>A square grid laid over a painted shape gets cut off at the edge, and the leftover cells are too thin for a ribbon. So the net has to grow from the shape itself.</p><ol><li>Dots are put down in rows. The first row follows the outline, the next one lies one cell further in, and so on to the middle.</li><li>Neighbours are joined by the rule of Delaunay: three dots make a triangle if the circle through them holds no other dot.</li><li>Triangles that lie side by side are put together in pairs, the squarest pair first. Four-sided cells let the strands cross almost at right angles.</li><li>Every cell is pulled towards a regular shape while the border slides along the outline, until the cells are about the same size.</li><li>Then every link gets its crossing, as in the first lesson.</li></ol>
${eq('rows of dots = way from the edge to the middle ÷ cell size', 'crossings = links')}
${more('Why ribbons do not run into each other', `<p>In a narrow tip, or where two strokes meet, even an even net can bring two strands closer than one ribbon is wide. The strands are then treated like soft ropes. Every point that has another strand nearer than ${V('d')} is pushed away from it by half of what is missing, its neighbours follow, and everything is drawn back a little to where it was. After some rounds there is room, and only the narrow place has changed.</p>${eq(`push = ½ (${V('d')} − distance)`, `${V('d')} = 0.52 cells`)}<p>Next to a crossing the two strands have to meet, so there ${V('d')} shrinks with the distance to the crossing.</p>`)}
${more('Why a butterfly comes out the same on both sides', `<p>Before the dots are put down, the shape is compared with its mirror image and with itself after a turn. If they match, every dot is put down in all the matching places at once. The net then has the symmetry of the shape, and so has the cloth.</p>`)}`,
        go: s => [
          'draw',
          {
            o: [
              {
                mode: 'area',
                closed: true,
                pat: 'free',
                pts: s.pts.map(p => [p[0] * 1.6, p[1] * 1.6, ...(p[2] ? [1] : [])]),
              },
            ],
          },
        ],
      },
      {
        nav: 'Two waves',
        t: 'Two waves make a mat',
        lead: 'Move <var>k</var> from 0 to 1 and a Lissajous curve turns into the path of a billiard ball.',
        init: () => ({ a: 3, b: 4, k: 0 }),
        ctl: s =>
          slide('a', 'Frequency <var>a</var>', 1, 8, s.a) +
          slide('b', 'Frequency <var>b</var>', 2, 11, s.b) +
          slide('k', 'Shape <var>k</var>', 0, 1, s.k, 0.05),
        draw: s => {
          const X = 190,
            Y = clamp(((190 * s.a) / s.b) * 1.1, 80, 170),
            cell = clamp(min((2 * X) / s.b, (2 * Y) / s.a) * 0.82, 15, 46);
          return { k: weave(K.liss(s.a, s.b, X, Y, min(s.k, 0.985)), { cell }), cell };
        },
        live: (s, { k }) =>
          `${both(K.gcd(s.a, s.b), k.strands.length, `gcd(${s.a}, ${s.b}) gives`)}<p>Crossings: 2 · ${s.a} · ${s.b} − ${s.a} − ${s.b} = ${2 * s.a * s.b - s.a - s.b}, and ${k.crossings.length} in the drawing</p>`,
        say: () => `<p>Let a point swing sideways with frequency ${V('a')} and up and down with frequency ${V('b')}. Its track is a Lissajous curve. Turn the cosine waves into triangle waves and the point runs in straight lines and bounces off the sides, like a billiard ball.</p>
${eq(`${V('x')} = ${V('X')} · ${V('w')}(${V('at')} + ${V('φ')}), &nbsp;${V('y')} = ${V('Y')} · ${V('w')}(${V('bt')})`, `strands = gcd(${V('a')}, ${V('b')})`, `crossings = 2${V('ab')} − ${V('a')} − ${V('b')}`)}
<p>${V('w')} is the wave used for rings. Whatever ${V('k')} is, ${V('w')} rises and falls together with the cosine, so the picture is only stretched along ${V('x')} and along ${V('y')}. No crossing appears or disappears. A Lissajous curve is therefore the mat with ${V('a')} rows and ${V('b')} columns in different clothes.</p><p>In three dimensions, Jones and Przytycki showed that Lissajous knots are the knots of a billiard ball in a cube.</p>`,
        go: s => [
          'draw',
          {
            o: K.liss(s.a, s.b, 330, clamp(((330 * s.a) / s.b) * 1.1, 150, 300), min(s.k, 0.985)),
            cell: clamp(min(660 / s.b, 500 / s.a) * 0.62, 24, 46),
          },
        ],
      },

      {
        nav: 'Gaps',
        t: 'Open a crossing, change the knot',
        lead: 'Tap a crossing to open it, tap again to open it the other way, and a third time to close it.',
        init: () => {
          const s = { p: 4, q: 6 };
          nth('Gaps').act('dice', s, 5);
          return s;
        },
        ctl: () =>
          `<div class="two">${act('one', 'Join into one strand')}${act('dice', 'Random, symmetric')}</div>${act('none', 'Close them all')}`,
        act: (a, s, seed) => {
          s.msg = '';
          if (a == 'none') {
            s.w = [];
            return;
          }
          let k = a == 'one' ? weave([K.panel(s.p, s.q, C)], { walls: s.w, single: true }) : null;
          if (k && k.strands.length > 1) {
            k = weave([K.panel(s.p, s.q, C)], { single: true });
            s.msg = 'The pattern had fallen into separate pieces, so all the gaps were closed first.';
          }
          if (!k) k = weave([K.panel(s.p, s.q, C)], { gaps: 0.75, seed: seed || 1 + floor(Math.random() * 9999) });
          s.w = k.graph.E.filter(e => e.s).map(e => ({ x: e.m[0], y: e.m[1], s: e.s }));
        },
        draw: s => {
          const k = weave([K.panel(s.p, s.q, C)], { walls: s.w });
          return {
            k,
            cell: C,
            over: c => {
              c.fillStyle = HOT;
              for (const e of k.graph.E) {
                if (e.s) {
                  const d = e.s == 1 ? e.T : [-e.T[1], e.T[0]];
                  c.strokeStyle = HOT;
                  c.lineWidth = 3;
                  c.lineCap = 'round';
                  c.beginPath();
                  c.moveTo(e.m[0] - d[0] * 11, e.m[1] - d[1] * 11);
                  c.lineTo(e.m[0] + d[0] * 11, e.m[1] + d[1] * 11);
                  c.stroke();
                }
              }
            },
          };
        },
        tap: (p, s, { k }) => {
          const L = k.graph.E,
            i = nearest(
              L.map(e => e.m),
              p,
              17,
            );
          if (i < 0) return false;
          const e = L[i],
            v = (e.s + 1) % 3,
            x = k.crossings.find(z => z.e == i),
            n = k.strands.length,
            two = x && x.over.k != x.under.k;
          s.w = s.w.filter(w => hypot(w.x - e.m[0], w.y - e.m[1]) > 5);
          if (v) s.w.push({ x: e.m[0], y: e.m[1], s: v });
          const m = weave([K.panel(s.p, s.q, C)], { walls: s.w }).strands.length;
          s.msg = e.s
            ? (v ? 'Opened the other way:' : 'Closed again:') + ` ${n} strands became ${m}.`
            : two
              ? `Two different strands met here. Opening it joined them: ${n} became ${m}.`
              : m > n
                ? `One strand crossed itself here. Opening it split the strand: ${n} became ${m}.`
                : `One strand crossed itself here, and opened this way it stays in one piece: still ${n}.`;
          return true;
        },
        live: (s, { k }) =>
          `<p>${s.msg || 'The orange marks are walls. Strands run along a wall instead of crossing.'}</p>${both(K.count(k.graph), k.strands.length, 'A matrix gives')}`,
        say: s => `<p>Most Celtic patterns are not a full mat. Some crossings are cut, and the four ends are joined again without crossing. There are two ways to join them. For the graph, one removes a link and the other shrinks it to a point. J. Romilly Allen proposed that knotwork grew out of Roman plaitwork by cutting and joining in this way.</p>
${eq('two strands meet &nbsp;→&nbsp; one strand fewer, either way', 'one strand crosses itself &nbsp;→&nbsp; one way splits it, the other does not', `patterns on this mat = ${sup(3, 2 * s.p * s.q - s.p - s.q)} ≈ ${(3 ** (2 * s.p * s.q - s.p - s.q)).toExponential(1).replace(/([\d.]+)e\+(\d+)/, (_, a, b) => `${a} × 10<sup>${b}</sup>`)}`)}
<p>Every crossing has three states, so even a small mat holds more patterns than anyone could look through. The same idea turns any mat with several strands into one endless strand.</p>
${more('Why one strand is always possible', `<p>As long as there are several strands and the picture hangs together, two different strands meet somewhere. Open that crossing and the two become one, and the picture still hangs together. Starting from ${V('c')} strands, ${V('c')} − 1 openings are enough.</p>`)}`,
        go: s => ['draw', { o: [K.panel(s.p, s.q, C)], walls: s.w }],
      },

      {
        nav: 'Counting',
        t: 'Counting strands without following them',
        lead: 'Change the links and see the matrix give the right number every time.',
        init: () => ({ b: board(3, 3, [3, 9]) }),
        ctl: () => `<div class="two">${act('fill', 'All the links')}${act('dice', 'Random graph')}</div>`,
        act: (a, s) => CH[0].act(a, s),
        draw: s => {
          const k = weave([linked(s)]),
            used = [...new Set(s.b.all.filter((_, i) => s.b.on[i]).flat())].sort((a, b) => a - b),
            n = used.length,
            ix = new Map(used.map((v, i) => [v, i])),
            M = used.map(() => new Array(n).fill(0));
          s.b.all.forEach(([a, b], i) => {
            if (!s.b.on[i]) return;
            a = ix.get(a);
            b = ix.get(b);
            M[a][a] ^= 1;
            M[b][b] ^= 1;
            M[a][b] ^= 1;
            M[b][a] ^= 1;
          });
          const R = M.map(r => r.slice()),
            piv = [];
          let r = 0;
          for (let j = 0; j < n && r < n; j++) {
            const p = R.findIndex((w, i) => i >= r && w[j]);
            if (p < 0) continue;
            [R[p], R[r]] = [R[r], R[p]];
            for (let i = 0; i < n; i++) if (i != r && R[i][j]) R[i] = R[i].map((x, q) => x ^ R[r][q]);
            piv.push(j);
            r++;
          }
          const P = K.plan(k, C, st()),
            at = P.strands.map(q => {
              const t = q.track.B;
              return k.strands.findIndex(z => abs(z.len - q.len) < 0.8 && K.distTo(z.pts, t[0][0]) < 0.5);
            });
          return {
            k,
            cell: C,
            used,
            M,
            R,
            piv,
            P,
            at,
            box: [-64, -64, 64, 64],
            over: c => {
              links(c, k.graph);
              dots(c, s, i => ix.get(i) + 1);
            },
          };
        },
        tap: (p, s) => CH[0].tap(p, s),
        live: (s, r) => {
          const n = r.used.length,
            tab = (T, cap, mark) =>
              `<figure><table class="mx"><tr><th></th>${T.map((_, i) => `<th>${i + 1}</th>`).join('')}</tr>${T.map((w, i) => `<tr><th>${mark ? '' : i + 1}</th>${w.map((x, j) => `<td class="${x ? 'one' : ''}${mark && mark[i] == j ? ' pv' : ''}">${x}</td>`).join('')}</tr>`).join('')}</table><figcaption>${cap}</figcaption></figure>`,
            c = n - r.piv.length,
            bits = r.at
              .map((i, q) =>
                i < 0
                  ? null
                  : [r.P.strands[q].color, r.used.map(v => (K.inside(r.k.strands[i].pts, s.b.pts[v]) ? 1 : 0))],
              )
              .filter(Boolean);
          return `<div class="tabs">${tab(r.M, 'The matrix L: 1 for odd, 0 for even')}${tab(r.R, 'After row reduction, with the pivots in orange', r.piv)}</div><p>${V('V')} = ${n}, and ${r.piv.length} rows are left that are not zero: ${n} − ${r.piv.length} = ${c}</p>${both(c, r.k.strands.length, 'The matrix gives')}<figure><table class="mx sol"><tr><th></th>${r.used.map((_, i) => `<th>${i + 1}</th>`).join('')}</tr>${bits.map(([col, b]) => `<tr><th><i style="background:${col}"></i></th>${b.map(x => `<td class="${x ? 'one' : ''}">${x}</td>`).join('')}</tr>`).join('')}</table><figcaption>Each strand is a solution of Lx = 0: the dots inside its loop get 1</figcaption></figure>`;
        },
        say: () => `<p>Write down the Laplacian matrix ${V('L')} of the graph. On the diagonal goes the number of links at each dot, elsewhere the number of links between two dots, and only odd or even is kept. The number of strands is the dimension of the solutions of ${V('Lx')} = 0.</p>
${eq(`strands = ${V('V')} − rank<sub>2</sub>(${V('L')})`)}
<p>Knot theory has known this for a long time. Silver and Williams wrote a short proof. The formulas for mats, borders and rings are special cases, and this one works whatever you draw.</p>
${more('Proof', `<p>Pick one strand. Give a dot or a face ${V('x')} = 1 if you cross that strand an odd number of times on the way out, and 0 otherwise.</p><ol><li>A link ${V('uv')} has a face ${V('f')} on one side and ${V('g')} on the other. Walking from ${V('u')} to ${V('v')}, or from ${V('f')} to ${V('g')}, crosses the same two strands at that crossing, so ${V('x')}<sub>u</sub> + ${V('x')}<sub>v</sub> = ${V('x')}<sub>f</sub> + ${V('x')}<sub>g</sub>.</li><li>Add this up over all the links at ${V('u')}. The right side vanishes, because every face round ${V('u')} is counted twice. What remains is row ${V('u')} of ${V('Lx')} = 0.</li><li>The other way round, every solution extends to the faces in exactly one way once the outside is 0, and can be read back as a set of strands. With ${V('c')} strands there are 2<sup>c</sup> solutions, which is dimension ${V('c')}.</li></ol><p>For opened crossings, remove the link or merge its two ends first, then use the same formula. If the merged links close up into a loop, add one for every loop, because the pattern falls apart into an inner and an outer piece.</p>`)}`,
        go: s => ['draw', { o: [linked(s)] }],
      },

      {
        group: 'Line and symmetry',
        nav: 'Smooth bends',
        t: 'How a strand bends',
        lead: 'Drag the orange dots, then tap a link to see which way the strands leave its crossing.',
        init: () => ({
          pts: [
            [0, -92],
            [88, -28],
            [54, 74],
            [-54, 74],
            [-88, -28],
            [0, 6],
          ],
          i: 0,
          h: true,
          d: -1,
        }),
        ctl: s => tick('h', 'Show the handles of the Bézier curves', s.h) + act('back', 'Back to the first shape'),
        act: (a, s) => {
          const n = nth('Smooth bends').init();
          s.pts = n.pts;
        },
        draw: s => {
          const k = weave([{ mode: 'graph', pts: s.pts, E: WHEEL }], { cell: 62 }),
            e = k.graph.E[min(s.i, k.graph.E.length - 1)],
            a = k.graph.V[e.a],
            b = k.graph.V[e.b],
            u = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2],
            f = [e.f[0] / 2, e.f[1] / 2],
            m = e.m;
          return {
            k,
            cell: 62,
            w: 0.16,
            box: [-150, -140, 150, 130],
            e,
            over: c => {
              c.lineCap = 'round';
              links(c, k.graph);
              if (s.h) {
                c.strokeStyle = GOLD;
                c.fillStyle = GOLD;
                c.lineWidth = 1.1;
                for (const t of k.strands)
                  for (const z of t.bez) {
                    c.beginPath();
                    c.moveTo(...z[0]);
                    c.lineTo(...z[1]);
                    c.moveTo(...z[3]);
                    c.lineTo(...z[2]);
                    c.stroke();
                    for (const q of [z[1], z[2]]) c.fillRect(q[0] - 1.8, q[1] - 1.8, 3.6, 3.6);
                  }
              }
              s.pts.forEach(p => {
                c.beginPath();
                c.arc(p[0], p[1], 7, 0, TAU);
                c.fillStyle = HOT;
                c.fill();
              });
              const R = [
                  [m[0] - u[0], m[1] - u[1]],
                  [m[0] + f[0], m[1] + f[1]],
                  [m[0] + u[0], m[1] + u[1]],
                  [m[0] - f[0], m[1] - f[1]],
                ],
                ln = (p, q, col, w) => {
                  c.strokeStyle = col;
                  c.lineWidth = w;
                  c.beginPath();
                  c.moveTo(...p);
                  c.lineTo(...q);
                  c.stroke();
                };
              ln(R[0], R[2], HOT, 4);
              ln(R[1], R[3], '#9fe0ff', 4);
              for (const g of [1, -1]) {
                const d = [u[0] + g * f[0], u[1] + g * f[1]],
                  l = 38 / hypot(...d),
                  P = [m[0] - d[0] * l, m[1] - d[1] * l],
                  Q = [m[0] + d[0] * l, m[1] + d[1] * l];
                ln(P, Q, '#081e22', 5);
                ln(P, Q, '#fff', 2.2);
              }
              pill(c, [R[2][0] + u[0] * 0.3, R[2][1] + u[1] * 0.3], 'e', HOT, '#2b0d06');
              pill(c, [R[1][0] + f[0] * 0.35, R[1][1] + f[1] * 0.35], 'f', '#9fe0ff', '#06262e');
            },
          };
        },
        down: (p, s, { k }) => {
          const v = nearest(s.pts, p, 16);
          if (v >= 0) {
            s.d = v;
            return true;
          }
          const i = nearest(
            k.graph.E.map(e => e.m),
            p,
            24,
          );
          if (i >= 0) {
            s.i = i;
            return true;
          }
        },
        move: (p, s) => {
          if (s.d < 0) return;
          const q = [clamp(p[0], -122, 122), clamp(p[1], -112, 100)];
          if (s.pts.every((v, i) => i == s.d || hypot(v[0] - q[0], v[1] - q[1]) > 34)) {
            const P = s.pts.map((v, i) => (i == s.d ? q : v));
            if (!crossed(P, WHEEL)) s.pts = P;
          }
          return true;
        },
        up: s => {
          s.d = -1;
          return true;
        },
        live: (s, { k, e }) => {
          const x = k.crossings.find(z => z.e == k.graph.E.indexOf(e)),
            u = [k.graph.V[e.b][0] - k.graph.V[e.a][0], k.graph.V[e.b][1] - k.graph.V[e.a][1]];
          return `<p>The chosen link: |${V('e')}| = ${hypot(...u).toFixed(0)}, |${V('f')}| = ${hypot(...e.f).toFixed(0)}. The strands cross at ${((Math.asin(clamp(x ? x.sin : 1, 0, 1)) * 180) / PI).toFixed(0)}°.</p><p class="dim">The two white lines point along ${V('e')} + ${V('f')} and ${V('e')} − ${V('f')}.</p>`;
        },
        say: () => `<p>A crossing sits in the middle of a link ${V('e')}. The directions of its two strands come from ${V('e')} and from ${V('f')}, the line that joins the middles of the faces on either side. One strand runs along ${V('e')} + ${V('f')}, the other along ${V('e')} − ${V('f')}. On a square grid ${V('e')} and ${V('f')} are equally long and at right angles, which gives exactly 45 degrees.</p>
${eq(`${V('m')} = (${V('a')} + ${V('b')}) / 2`, `${V('d')}<sub>±</sub> = (${V('e')} ± ${V('f')}) / |${V('e')} ± ${V('f')}|`)}
<p>Between two crossings runs one cubic Bézier curve. The length of its handles follows John Hobby’s formula from METAFONT, the font design program. ${V('θ')} and ${V('φ')} are the angles at which the curve leaves and arrives, measured from the straight line between the two crossings.</p>
<div class="eq wide"><p>${V('ρ')}(${V('θ')}, ${V('φ')}) = ${frac(`2 + √2 (sin ${V('θ')} − sin ${V('φ')}/16)(sin ${V('φ')} − sin ${V('θ')}/16)(cos ${V('θ')} − cos ${V('φ')})`, `3 (1 + ½(√5 − 1) cos ${V('θ')} + ½(3 − √5) cos ${V('φ')})`)}</p><p>handle = ${V('ρ')} × distance between the crossings</p></div>
<p class="dim">The lab limits how far ${V('f')} may lean, so that two strands never cross too flatly in a distorted net.</p>`,
        go: s => [
          'draw',
          { o: [{ mode: 'graph', closed: true, pts: s.pts.map(p => [p[0] * 2, p[1] * 2]), E: WHEEL }], cell: 90 },
        ],
      },

      {
        nav: 'Mirrors',
        t: 'A mirror swaps over and under',
        lead: 'Choose how many times the motif is repeated, then hold the pattern up to a mirror and compare the crossings.',
        init: () => ({ n: 6, mir: true, see: false }),
        ctl: s =>
          slide('n', 'Repeats <var>n</var>', 2, 10, s.n) +
          tick('mir', 'Add the mirror image of the motif', s.mir) +
          tick('see', 'Look at it in a mirror', s.see),
        draw: s => {
          const o = petals(s),
            k = weave(o),
            hit = f => {
              let n = 0,
                all = 0;
              for (const x of k.crossings) {
                const p = f(x.p),
                  q = k.crossings.find(z => hypot(z.p[0] - p[0], z.p[1] - p[1]) < 6);
                if (!q) continue;
                all++;
                const d = f(way(k, x)),
                  e = way(k, q);
                if (abs(d[0] * e[1] - d[1] * e[0]) > 0.5 * hypot(...d) * hypot(...e)) n++;
              }
              return [n, all];
            },
            a = TAU / s.n;
          return {
            k,
            cell: C,
            turn: hit(p => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a)]),
            mirror: hit(p => [-p[0], p[1]]),
            flip: s.see,
            over: c => {
              if (!s.see) return;
              c.strokeStyle = HOT;
              c.lineWidth = 2;
              c.setLineDash([6, 6]);
              c.beginPath();
              c.moveTo(0, -420);
              c.lineTo(0, 420);
              c.stroke();
              c.setLineDash([]);
            },
          };
        },
        live: (s, r) =>
          `<p>Turned by 360/${s.n} degrees, over and under change places at ${r.turn[0]} of ${r.turn[1]} crossings.</p>${r.mirror[1] > r.k.crossings.length * 0.95 ? `<p class="ok">In the mirror, over and under change places at ${r.mirror[0]} of ${r.mirror[1]} crossings.</p>` : '<p>The lines of this pattern have no mirror symmetry to begin with, so the crossings cannot be compared one by one.</p>'}`,
        say: () => `<p>Turn a motif round the centre ${V('n')} times by 360/${V('n')} degrees and the pattern has the rotation symmetry ${V('C')}<sub>n</sub>. Add mirror images of the motif and it becomes ${V('D')}<sub>n</sub>, with 2${V('n')} ways to land on itself.</p>
${eq(`${V('p')} ↦ (${V('x')} cos ${V('α')} − ${V('y')} sin ${V('α')}, ${V('x')} sin ${V('α')} + ${V('y')} cos ${V('α')}), &nbsp;${V('α')} = 2π${V('j')}/${V('n')}`, `mirror: (${V('x')}, ${V('y')}) ↦ (−${V('x')}, ${V('y')})`)}
<p>A pattern that goes over and under has one restriction that flat patterns do not have. A mirror swaps left and right, so the rule from the second lesson turns every crossing upside down. The lines alone can have a mirror symmetry. With the crossings included, you have to turn the paper over as well to make the two match.</p>
<p>A strip that can be seen from both sides has 31 possible symmetry types. Seven need the front and back to be mirror images, which a crossing does not allow. Cromwell ruled out 14 more with the over-and-under rule, which leaves 10 for Celtic strips.</p>`,
        go: s => [
          'draw',
          {
            o: petals(s)
              .slice(0, 1)
              .map(o => ({ ...o, sym: s.n, mir: s.mir }))
              .concat(petals(s).slice(-1)),
          },
        ],
      },

      {
        nav: 'Rope borders',
        t: 'A border from waves',
        lead: 'Choose a symmetry. Dashed lines are mirrors, dots are half-turn centres and the dotted line is a glide.',
        init: () => ({ ty: 1, q: ROPE(1) }),
        ctl: s =>
          pick(
            'ty',
            FRZ.map((f, i) => [i, f[0]]),
            s.ty,
          ) + act('next', 'Other waves'),
        act: (a, s) => {
          s.q = CV.anyFrieze(+s.ty, Math.random);
          s.of = +s.ty;
        },
        draw: s => {
          const ty = +s.ty;
          if ((s.of == null ? 1 : s.of) != ty) {
            s.q = ROPE(ty);
            s.of = ty;
          }
          const n = 3,
            q = { ...s.q, type: ty, reps: n, bend: false },
            u = 420 / (n * q.K),
            k = CV.rope({ ...q, unit: u, lift: CV.FRIEZES[ty].ropes == 2 ? (q.lift == null ? 0.8 : q.lift) : 0 }),
            h = max(60, ...k.strands.flatMap(t => t.pts.map(p => abs(p[1])))) + 16,
            X = z => u * (z - n / 2) * q.K,
            H = CV.FRIEZES[ty].has;
          return {
            k,
            cell: k.cell,
            w: 0.3,
            thin: 0.5,
            q,
            u,
            box: [-225, -h - 6, 225, h + 6],
            over: c => {
              c.strokeStyle = c.fillStyle = HOT;
              c.lineWidth = 1.8;
              if (H.mirror || H.glide) {
                c.setLineDash(H.mirror ? [9, 6] : [1.5, 6]);
                c.lineCap = 'round';
                c.beginPath();
                c.moveTo(-216, 0);
                c.lineTo(216, 0);
                c.stroke();
              }
              if (H.upright) {
                c.setLineDash([9, 6]);
                c.beginPath();
                for (let j = 0; j <= 2 * n; j++) {
                  const x = X(j / 2 + (ty == 5 ? 0.25 : 0));
                  if (abs(x) < 214) {
                    c.moveTo(x, -h);
                    c.lineTo(x, h);
                  }
                }
                c.stroke();
              }
              c.setLineDash([]);
              if (H.half)
                for (let j = 0; j <= 2 * n; j++) {
                  c.beginPath();
                  c.arc(X(j / 2), 0, 5.5, 0, TAU);
                  c.fill();
                  c.strokeStyle = '#2b0d06';
                  c.lineWidth = 1.4;
                  c.stroke();
                }
            },
          };
        },
        live: (s, r) => {
          const f = CV.friezeSymmetry(r.q),
            has = CV.FRIEZES[+s.ty].has,
            W = [
              ['half', 'half-turns'],
              ['upright', 'upright mirrors'],
              ['mirror', 'a mirror along the middle'],
              ['glide', 'a glide'],
            ],
            found = W.filter(([k]) => f[k]).map(w => w[1]);
          return `<p>${FRZ[+s.ty][1]}</p><p class="ok">Measured on this curve: ${found.length ? found.join(', ') : 'it repeats, and nothing more'}${W.every(([k]) => !!has[k] == !!f[k]) ? '.' : ', which is not what was expected.'}</p><p class="dim">${s_(r.k.strands.length, 'rope')}. ${r.k.clash ? 'Some crossings disagree.' : 'Two colours settle every crossing.'}</p>`;
        },
        say: () => `<p>A rope that repeats is a steady drift plus waves. Farris and Rossing noticed that you can choose its symmetry in advance: it depends only on which waves you let in.</p>
${eq(`${V('x')}(${V('t')}) = ${V('K')}${V('t')} / 2π + waves, &nbsp;${V('y')}(${V('t')}) = waves`)}
<ul class="list"><li><b>Half-turns:</b> sines only.</li><li><b>Upright mirrors:</b> sines in ${V('x')}, cosines in ${V('y')}.</li><li><b>Glide:</b> even waves in ${V('x')}, odd waves in ${V('y')}.</li><li><b>Glide and upright mirrors:</b> the same with sines only.</li><li><b>A mirror along the middle:</b> any waves, and a second rope that is the reflection of the first.</li></ul>
<p>Over and under follow the shading rule from the second lesson, now on an endless strip.</p>
${more('Why the long mirror needs two ropes', `<p>Suppose one rope were its own reflection in the middle line. The reflection keeps ${V('x')} and the direction of travel, so it sends the point at time ${V('t')} to the point at some later or earlier time, and it keeps the order of the points. Doing it twice brings every point home. An order-keeping rule that undoes itself can only leave every point where it is. So every point lies on the mirror, and the rope is a straight line.</p>`)}
${more('Why there are seven symmetries', '<p>Besides sliding, a strip can be moved onto itself by a half-turn, an upright mirror, a mirror along the middle, or a glide, which is that mirror with half a step. Combining two of them always produces a third, and only seven collections are complete: none, half-turns, upright mirrors, the long mirror, the glide, glide with upright mirrors and half-turns, and everything together.</p>')}
<p class="dim">Their paper is from 1999, and its only program was a Java applet.</p>`,
        go: (s, r) => [
          'ropes',
          {
            kind: 'frieze',
            type: +s.ty,
            K: r.q.K,
            x: r.q.x,
            y: r.q.y,
            lift: r.q.lift == null ? 0.8 : r.q.lift,
            bend: false,
            reps: 4,
          },
        ],
      },

      {
        nav: 'Rosettes',
        t: 'Wheels on wheels',
        lead: 'Turn the wheels and follow the pen at the end of the last arm.',
        init: () => ({ p: 9, m: 5, a: 0.41, b: 0.27, t: 12 }),
        ctl: s =>
          slide('p', 'Fold <var>p</var>', 3, 12, s.p) +
          slide('m', 'Remainder <var>m</var>', 1, 11, s.m) +
          slide('a', 'Second wheel', 0, 1, s.a, 0.01) +
          slide('b', 'Third wheel', 0, 0.6, s.b, 0.01) +
          slide('t', 'Turn', 0, 100, s.t),
        draw: s => {
          const m = 1 + ((s.m - 1) % (s.p - 1)),
            q = {
              p: s.p,
              m,
              wheels: [
                { j: 0, a: 1 },
                { j: 1, a: s.a },
                { j: -1, a: s.b },
              ],
            },
            f = CV.rosettePoint(q),
            sp = q.wheels.map(w => m + s.p * w.j),
            g = sp.filter((_, i) => q.wheels[i].a).reduce(K.gcd, 0) || 1,
            k = CV.rosette({ ...q, size: 190 });
          let r = 1e-9;
          for (let i = 0; i < 900; i++) r = max(r, hypot(...f((i * TAU) / g / 900)));
          const z = 190 / r,
            t = ((s.t / 100) * TAU) / g;
          let off = 0;
          const turn = (TAU * m) / s.p;
          for (let i = 0; i < 40; i++) {
            const u = i * 0.157,
              A = f(u),
              B = f(u + TAU / s.p);
            off = max(
              off,
              hypot(B[0] - A[0] * cos(turn) + A[1] * sin(turn), B[1] - A[0] * sin(turn) - A[1] * cos(turn)),
            );
          }
          return {
            k,
            cell: 24,
            w: 0.34,
            thin: 0.45,
            sp,
            m,
            off,
            box: [-200, -200, 200, 200],
            over: c => {
              let x = 0,
                y = 0;
              q.wheels.forEach((w, i) => {
                if (!w.a) return;
                const n = sp[i];
                c.strokeStyle = [HOT, GOLD, '#9fe0ff'][i];
                c.lineWidth = 1.4;
                c.globalAlpha = 0.7;
                c.beginPath();
                c.arc(x, y, w.a * z, 0, TAU);
                c.stroke();
                c.globalAlpha = 1;
                const X = x + w.a * z * cos(n * t),
                  Y = y - w.a * z * sin(n * t);
                c.lineWidth = 3;
                c.beginPath();
                c.moveTo(x, y);
                c.lineTo(X, Y);
                c.stroke();
                x = X;
                y = Y;
              });
              c.fillStyle = HOT;
              c.strokeStyle = '#2b0d06';
              c.lineWidth = 1.6;
              c.beginPath();
              c.arc(x, y, 7, 0, TAU);
              c.fill();
              c.stroke();
            },
          };
        },
        live: (s, r) => {
          const g = K.gcd(r.m, s.p);
          return `<p>Speeds ${r.sp.map(neg).join(', ')}: each is ${r.m} more than a multiple of ${s.p}.</p><p class="ok">Turned by ${r.m}/${s.p} of a full turn, the curve ${r.off < 1e-9 ? 'lands on itself' : 'misses itself'}.</p>${g > 1 ? `<p class="dim">${r.m} and ${s.p} share the factor ${g}, so only ${s.p / g}-fold symmetry is left.</p>` : ''}`;
        },
        say: () => `<p>Fix a wheel to the rim of a turning wheel, and a third to the rim of that one. A pen on the last rim draws a rosette. Farris found in 1996 exactly when it is symmetric: all the speeds must leave the same remainder when divided by ${V('p')}.</p>
${eq(`${V('z')}(${V('t')}) = Σ ${V('a')}<sub>k</sub> ${V('e')}<sup>i ${V('n')}<sub>k</sub> ${V('t')}</sup>, &nbsp;all ${V('n')}<sub>k</sub> ≡ ${V('m')} (mod ${V('p')})`, `${V('z')}(${V('t')} + 2π/${V('p')}) = ${V('e')}<sup>2πi ${V('m')}/${V('p')}</sup> · ${V('z')}(${V('t')})`)}
${more('Proof', `<p>Write ${V('n')} = ${V('m')} + ${V('pj')}. After a ${V('p')}th of the time this wheel has turned further by 2π${V('n')}/${V('p')} = 2π${V('m')}/${V('p')} + 2π${V('j')}. The last part is a number of whole turns and changes nothing. So every wheel has moved on by the same angle, and the whole picture has simply been turned.</p>`)}
<p>A curve that repeats after a ${V('p')}th of the time also has its crossings in groups of ${V('p')}. The shading rule treats all of them alike, so the weave has the same symmetry as the line.</p>`,
        go: (s, r) => [
          'ropes',
          {
            kind: 'rosette',
            p: s.p,
            m: r.m,
            wheels: [
              { j: 0, a: 1, f: 0 },
              { j: 1, a: s.a, f: 0 },
              { j: -1, a: s.b, f: 0 },
            ],
          },
        ],
      },

      {
        nav: 'Even bending',
        t: 'A curve with a straight graph',
        lead: 'Change <var>α</var>. The curve above keeps its ends, and the measured points below stay on a line of slope <var>α</var>.',
        init: () => ({ al: -1, a: 34, b: 62 }),
        ctl: s =>
          slide('al', 'Slope <var>α</var>', -3, 3, s.al, 0.1) +
          slide('a', 'Leaves at', 2, 80, s.a) +
          slide('b', 'Arrives at', 2, 80, s.b),
        draw: s => {
          const g = CV.aestheticSegment((s.a * PI) / 180, (s.b * PI) / 180, s.al),
            W = CV.walkSegment(g, 120),
            e = W[W.length - 1],
            a = atan2(e.y, e.x),
            l = 330 / hypot(e.x, e.y),
            P = W.map(w => [-165 + l * (w.x * cos(a) + w.y * sin(a)), 40 + l * (w.y * cos(a) - w.x * sin(a))]),
            top = min(...P.map(p => p[1])),
            low = max(...P.map(p => p[1])),
            D = W.map((w, i) => {
              const u = i / 120,
                k = CV.curvature(g, u),
                h = w.h - a;
              return [P[i][0] + sin(h) * k * 17, P[i][1] - cos(h) * k * 17];
            }),
            y0 = min(top, ...D.map(p => p[1])),
            y1 = max(low, ...D.map(p => p[1])),
            x0 = min(-180, ...D.map(p => p[0] - 8)),
            x1 = max(180, ...D.map(p => p[0] + 8)),
            G = CV.logCurvature(g),
            own = g.alpha == s.al,
            both_ = g.k0 * g.k1 < 0,
            base = y1 + 34,
            bx = [-165, base, 165, base + 150],
            span =
              G.length > 3
                ? [
                    min(...G.map(p => p[0])),
                    max(...G.map(p => p[0])),
                    min(...G.map(p => p[1])),
                    max(...G.map(p => p[1])),
                  ]
                : null;
          return {
            hide: true,
            k: { strands: [], crossings: [] },
            g,
            G,
            own,
            both_,
            slope: G.length > 5 ? CV.slope(G) : null,
            box: [x0, y0 - 10, x1, bx[3] + 10],
            over: c => {
              c.strokeStyle = HOT;
              c.lineWidth = 1;
              c.globalAlpha = 0.6;
              c.beginPath();
              for (let i = 0; i <= 120; i += 3) {
                c.moveTo(...P[i]);
                c.lineTo(...D[i]);
              }
              c.stroke();
              c.globalAlpha = 1;
              c.lineWidth = 1.8;
              c.beginPath();
              D.forEach(p => c.lineTo(...p));
              c.stroke();
              c.strokeStyle = INK;
              c.lineWidth = 6;
              c.lineCap = 'round';
              c.beginPath();
              P.forEach(p => c.lineTo(...p));
              c.stroke();
              for (const p of [P[0], P[120]]) {
                c.beginPath();
                c.arc(p[0], p[1], 6, 0, TAU);
                c.fillStyle = HOT;
                c.fill();
              }
              c.fillStyle = '#0b2e34';
              c.beginPath();
              c.roundRect(bx[0], bx[1], 330, 150, 10);
              c.fill();
              if (!span) {
                label(
                  c,
                  [0, base + 80],
                  both_ ? 'It turns both ways: the radius runs through infinity' : 'A circle: the radius never changes',
                  DIM,
                  13,
                );
                label(c, [bx[0] + 74, base + 15], 'log-curvature graph', DIM, 12);
                return;
              }
              const k = min(290 / max(0.2, span[1] - span[0]), 112 / max(0.2, span[3] - span[2])),
                X = v => (v - (span[0] + span[1]) / 2) * k,
                Y = v => base + 79 - (v - (span[2] + span[3]) / 2) * k;
              c.save();
              c.beginPath();
              c.rect(bx[0], bx[1], 330, 150);
              c.clip();
              c.strokeStyle = '#4d8086';
              c.lineWidth = 1.4;
              c.beginPath();
              c.moveTo(-300, base + 79 + 300 * g.alpha);
              c.lineTo(300, base + 79 - 300 * g.alpha);
              c.stroke();
              c.fillStyle = own ? HOT : GOLD;
              G.forEach((p, i) => {
                if (i % 2) return;
                c.beginPath();
                c.arc(X(p[0]), Y(p[1]), 3.4, 0, TAU);
                c.fill();
              });
              c.restore();
              label(c, [g.alpha < 0 ? bx[2] - 74 : bx[0] + 74, base + 15], 'log-curvature graph', DIM, 12);
            },
          };
        },
        live: (s, r) => {
          const n = [
            [-1, 'a clothoid, the bend of roads and railways'],
            [0, 'Nielsen’s spiral'],
            [1, 'a logarithmic spiral, as in shells'],
            [2, 'the involute of a circle, traced by an unwinding thread'],
          ].find(v => abs(v[0] - r.g.alpha) < 1e-9);
          return `${r.slope == null ? (r.both_ ? '<p>This piece turns one way and then the other. Bring the two angles closer together to see its graph.</p>' : '<p>Both ends bend alike, so this piece is part of a circle.</p>') : `<p class="ok">Slope measured on the curve: ${neg(r.slope.toFixed(2))}, wanted ${neg((+r.g.alpha).toFixed(2))}</p>`}${n ? `<p>This is ${n[1]}.</p>` : ''}${r.own ? '' : `<p class="dim">No curve with α = ${neg(s.al)} fits these ends, so a clothoid is drawn.</p>`}`;
        },
        say: () => `<p>In the late 1990s Harada and his colleagues measured curves that people find beautiful, from butterfly wings and birds’ eggs to swords and car bodies. They asked how much of the length is spent at each radius of bending and plotted both on logarithmic scales. The good curves gave nearly straight lines. Miura turned this round in 2006 and asked for the curves whose line is exactly straight.</p>
${eq(`${V('ρ')}<sup>${V('α')}</sup> = ${V('c')}${V('s')} + ${V('d')} &nbsp;(${V('α')} ≠ 0)`, `${V('ρ')} = ${V('e')}<sup>${V('c')}${V('s')} + ${V('d')}</sup> &nbsp;(${V('α')} = 0)`, `log(${V('ρ')} · d${V('s')}/d${V('ρ')}) = ${V('α')} log ${V('ρ')} + constant`)}
<p>${V('ρ')} is the radius of bending and ${V('s')} the length along the curve. One number, ${V('α')}, sets the character of the curve, and four classics are special cases: −1 is the clothoid, 0 Nielsen’s spiral, 1 the logarithmic spiral and 2 the involute of a circle.</p>
${more('Why the graph is a straight line', `<p>Differentiate ${V('ρ')}<sup>${V('α')}</sup> = ${V('cs')} + ${V('d')}. You get ${V('α')} ${V('ρ')}<sup>${V('α')}−1</sup> d${V('ρ')} = ${V('c')} d${V('s')}, so ${V('ρ')} · d${V('s')}/d${V('ρ')} = (${V('α')}/${V('c')}) ${V('ρ')}<sup>${V('α')}</sup>. Take logarithms and ${V('α')} becomes the slope.</p>`)}
${more('How the lab runs through many points', `<p>Every piece between two points is one such curve. The directions at the points are the unknowns. They are solved together so that the bending on both sides of every point agrees, and the comb has no steps. Only a negative ${V('α')} can straighten out and turn the other way, because only then does the radius reach infinity at a finite length. A piece that has to turn both ways, and cannot, is drawn as a clothoid, and the lab says so.</p>`)}`,
        go: s => ['splines', { al: s.al }],
      },

      {
        group: 'Curved surfaces',
        nav: 'Too many tiles',
        t: 'Weaving a sheet that is not flat',
        lead: 'Change the tile and how many meet at a corner. Drag the picture to turn it or to travel.',
        init: () => ({ p: 4, q: 5, M: null }),
        ctl: s =>
          slide('p', 'Sides <var>p</var>', 3, 8, s.p) +
          slide('q', 'At a corner <var>q</var>', 3, 8, s.q) +
          tick('net', 'Show the tiles', s.net),
        draw: s => {
          const c = (s.p - 2) * (s.q - 2),
            key = s.p + ',' + s.q,
            geo = c < 4 ? 'ball' : c == 4 ? 'flat' : 'hyp';
          if (s.was != geo) {
            s.was = geo;
            s.M = null;
          }
          const pic = once('w' + key, () =>
              INS.weave.build({
                ...INS.weave.fresh(),
                geo,
                p: s.p,
                q: s.q,
                ball: key,
                flat: key,
                rows: 6,
                cols: 6,
                size: geo == 'flat' ? 150 : 300,
                band: geo != 'ball',
              }),
            ),
            M = s.M || (geo == 'ball' ? START.ball : SF.one()),
            R = figure3(pic, M, { w: geo == 'ball' ? 0.3 : 0.42 });
          return {
            ...R,
            c,
            over: x => {
              if (R.rim) {
                x.strokeStyle = INK;
                x.globalAlpha = 0.5;
                x.lineWidth = 1.2;
                x.beginPath();
                x.arc(0, 0, RD, 0, TAU);
                x.stroke();
                x.globalAlpha = 1;
              }
              if (s.net) net(x, pic, M);
            },
          };
        },
        ...spin,
        live: (s, r) => {
          const a = ((s.p - 2) * 180) / s.p,
            t = a * s.q,
            d = abs(360 - t),
            n = v => +v.toFixed(1);
          return `<p>${s.q} corners of ${n(a)}° make ${n(t)}°${r.c == 4 ? ', exactly a full turn' : `, ${n(d)}° ${r.c < 4 ? 'less' : 'more'} than a full turn`}.</p><p class="ok">(${s.p} − 2)(${s.q} − 2) = ${r.c}${r.c < 4 ? ' &lt; 4: the sheet closes into a ball' : r.c == 4 ? ': the sheet is flat' : ' &gt; 4: the sheet is the hyperbolic plane'}</p>${r.c < 4 ? `<p>${r.pic.count[0]} rings and ${r.pic.count[1]} crossings</p>` : ''}`;
        },
        say: () => `<p>Put ${V('q')} regular tiles with ${V('p')} sides round one corner. In a flat sheet every tile takes (${V('p')} − 2) · 180°/${V('p')} there. If that adds up to less than 360 degrees, the sheet has to bend until it closes into a ball. If it adds up to more, there is too much sheet for a plane. That is the hyperbolic plane. The disc shows all of it, drawn smaller and smaller towards the rim.</p>
${eq(`(${V('p')} − 2)(${V('q')} − 2) &lt; 4 &nbsp;ball`, `(${V('p')} − 2)(${V('q')} − 2) = 4 &nbsp;flat`, `(${V('p')} − 2)(${V('q')} − 2) &gt; 4 &nbsp;hyperbolic plane`)}
<p>The recipe for the knot does not change. A crossing goes in the middle of every side, and strands join the middles of neighbouring sides. Every strand then follows a straight line of its own world: a great circle on the ball, and on the disc an arc that would meet the rim at right angles.</p>
${more('Why the strands are straight', '<p>Turn the whole tiling half way round the middle of a side. The tiling lands on itself, and so does the weave. The part of a strand that comes into the crossing is carried onto the part that leaves it, so the two are one straight line.</p>')}
${more('The rings on a ball', '<p>With three triangles at a corner there are three rings. They are the Borromean rings: no two are linked, yet the three cannot be pulled apart. The cube and the octahedron give four rings, the icosahedron and the dodecahedron six.</p>')}
<p class="dim">Dunham described Celtic patterns on these tilings in 2000. The search for this lab found no version that runs in a browser.</p>`,
        go: (s, r) => [
          'weave',
          r.c < 4
            ? { geo: 'ball', ball: s.p + ',' + s.q, band: false }
            : r.c == 4
              ? { geo: 'flat', flat: s.p + ',' + s.q }
              : { geo: 'hyp', p: s.p, q: s.q },
        ],
      },

      {
        nav: 'Any surface',
        t: 'A basket on any surface',
        lead: 'Choose a surface and drag to turn it. The same rule weaves them all.',
        init: () => ({ sh: 'eight', one: false, M: null }),
        ctl: s =>
          pick(
            'sh',
            [
              ['football', 'Football'],
              ['torus', 'Ring'],
              ['eight', 'Two holes'],
              ['vase', 'Vase'],
            ],
            s.sh,
          ) + tick('one', 'Join everything into one strand', s.one),
        draw: s => {
          if (s.was != s.sh) {
            s.was = s.sh;
            s.M = null;
          }
          const pic = once('m' + s.sh + s.one, () =>
            INS.weave.build({
              ...INS.weave.fresh(),
              ...(s.sh == 'torus'
                ? { geo: 'torus', a: 20, b: 8 }
                : { geo: 'model', model: s.sh, fine: s.sh == 'eight' ? 1 : 0 }),
              solid: true,
              band: false,
              single: s.one,
            }),
          );
          return { ...figure3(pic, s.M || START[s.sh] || START.ball, { w: 0.36 }), alt: alternate(pic.strands) };
        },
        ...spin,
        live: (s, r) => {
          const f = r.pic.facts.find(v => /Corners/.test(v[0]));
          return `${f ? `<p>Corners − sides + tiles = ${f[1]}</p>` : ''}<p class="ok">${s_(r.pic.count[0], 'strand')}, ${r.pic.count[1]} crossings, and ${r.alt ? 'every strand goes over and under in turn' : 'somewhere the turns fail'}</p>`;
        },
        say: () => `<p>Any net of tiles will do. Walk along a strand towards the middle of a side. On one hand you have a corner of the net, on the other the middle of a tile. Go over if the corner is on your left. Crossing the side swaps the two, so next time you go under.</p>
<p>Another way to see it: every side of the net becomes two strands twisted once round each other, and all the twists turn the same way. A right-handed screw is right-handed from whichever side you look, so nothing here needs the surface to be flat.</p>
${eq(`corners − sides + tiles = 2 − 2${V('g')}`, 'crossings = sides')}<p class="dim">${V('g')} is the number of holes through the surface, as in a ring (1) or a pair of glasses (2).</p>
${more('What was proved', '<p>Akleman, Chen, Xing and Gross showed in 2009 that twisting any choice of sides of a net on a closed two-sided surface gives strands that go over and under in turn. A year later the group showed that some choice always gives a single strand. Their program runs on the desktop. The lab gets to one strand by opening crossings where two different strands meet, as in the lesson on gaps.</p>')}
<p>In the lab you can also open a mesh of your own, saved as an OBJ file.</p>`,
        go: s => [
          'weave',
          s.sh == 'torus'
            ? { geo: 'torus', a: 24, b: 9, solid: true, band: false, single: s.one }
            : { geo: 'model', model: s.sh, fine: s.sh == 'eight' ? 1 : 0, solid: true, band: false, single: s.one },
        ],
      },

      {
        nav: 'Any outline',
        t: 'Curved space pressed into a shape',
        lead: 'Drag inside the shape to move the middle of the pattern.',
        init: () => ({ sh: 'heart', pq: '4,5', at: null }),
        ctl: s =>
          pick(
            'sh',
            [
              ['heart', 'Heart'],
              ['bean', 'Bean'],
              ['star', 'Star'],
            ],
            s.sh,
          ) +
          pick(
            'pq',
            [
              ['4,5', '4 · 5'],
              ['7,3', '7 · 3'],
              ['3,7', '3 · 7'],
              ['6,4', '6 · 4'],
            ],
            s.pq,
          ),
        draw: s => {
          if (s.was != s.sh) {
            s.was = s.sh;
            s.at = null;
          }
          const P = FORM[s.sh],
            [p, q] = s.pq.split(',').map(Number),
            key = 'o' + [s.sh, s.pq, s.at, !!s.held].join(),
            g = once(key, () => {
              const g = SF.fillShape(P, p, q, { least: s.held ? 11 : 6, most: 700, ...(s.at ? { centre: s.at } : {}) }),
                L = SF.split(g.strands)
                  .map(t => ({
                    ...t,
                    away: hypot(t.X[t.X.length >> 1] - g.centre[0], t.Y[t.Y.length >> 1] - g.centre[1]),
                  }))
                  .sort((a, b) => a.away - b.away);
              L.forEach((t, i) => (t.ci = i));
              g.bands = P3.bands(L, st(0.42, COLS), g.unit);
              g.ang = angles(g);
              return g;
            }),
            a = (2 * Math.atan(cos(PI / p) / cos(PI / q)) * 180) / PI;
          return {
            g,
            want: min(a, 180 - a),
            box: [-200, -190, 200, 190],
            on: (l, px) => P3.paintBands(l, g.bands, null, px),
            over: c => {
              c.strokeStyle = INK;
              c.globalAlpha = 0.5;
              c.lineWidth = 1.4;
              c.beginPath();
              P.forEach(v => c.lineTo(...v));
              c.closePath();
              c.stroke();
              c.globalAlpha = 1;
              c.beginPath();
              c.arc(...g.centre, 7, 0, TAU);
              c.fillStyle = HOT;
              c.strokeStyle = '#2b0d06';
              c.lineWidth = 1.6;
              c.fill();
              c.stroke();
            },
          };
        },
        down: (p, s) => {
          const P = FORM[s.sh];
          if (!K.inside(P, p)) return false;
          s.held = true;
          nth('Any outline').move(p, s);
          return true;
        },
        move: (p, s) => {
          if (!s.held) return;
          const P = FORM[s.sh];
          if (K.inside(P, p) && K.distTo(P, p, true) > 16) s.at = p.map(round);
          return true;
        },
        up: s => {
          s.held = false;
          return true;
        },
        live: (s, r) => {
          const A = r.g.ang;
          return `<p>On the hyperbolic plane the strands cross at ${r.want.toFixed(1)}°.</p><p class="ok">In the shape, ${A.length} crossings measured: ${min(...A).toFixed(1)}° to ${max(...A).toFixed(1)}°</p><p class="dim">Lengths are far from equal, the angles are not.</p>`;
        },
        say: () => `<p>Riemann stated in 1851 that every region without holes, however wild its outline, can be laid out from a round disc without changing a single angle. Only sizes change. Once you have decided where the middle goes and which way is up, there is exactly one way to do it.</p>
<p>The hyperbolic weave already lives on a disc and gets smaller towards the rim. Send it through this map and it fills the shape to the edge, with every crossing still at its proper angle.</p>
${eq(`${V('f')}(${V('z')}) = (${V('z')} − ${V('a')}) · ${V('e')}<sup>${V('h')}(${V('z')})</sup>`, `log |${V('f')}(${V('z')})| = 0 on the outline`)}
<p>The lab finds ${V('f')} with point charges. It puts 132 of them just outside the outline and chooses their strengths so that the outline becomes the unit circle. This is Amano’s charge simulation method from 1994. The strands are then carried back from the disc step by step.</p>
<p class="dim">A shape with a cut-out has no such map from a disc. The lab fills those with another pattern.</p>`,
        go: s => [
          'draw',
          {
            o: [
              {
                mode: 'area',
                closed: true,
                pat: 'hyp',
                pq: s.pq,
                pts: FPTS[s.sh].map(p => [p[0] * 1.55, p[1] * 1.55, ...(p[2] ? [1] : [])]),
              },
            ],
          },
          { pal: 6, look: { w: 42, b: 5, g: 2 } },
        ],
      },

      {
        group: 'Numbers, rules and single lines',
        nav: 'Fractions',
        t: 'A knot for every fraction',
        lead: 'Change the twists. The fraction, the number of strands and the colouring all follow.',
        init: () => ({ a: 2, b: 1, c: 1, d: 2, num: true }),
        ctl: s =>
          slide('a', 'First twist', 1, 6, s.a) +
          slide('b', 'Second', 0, 5, s.b, 1, 'none') +
          slide('c', 'Third', 0, 5, s.c, 1, 'none') +
          slide('d', 'Fourth', 0, 5, s.d, 1, 'none') +
          tick('num', 'Number the arcs', s.num),
        draw: s => {
          const a = [s.a];
          for (const k of ['b', 'c', 'd']) {
            if (!s[k]) break;
            a.push(s[k]);
          }
          const k = CV.rational(a),
            col = CV.colouring(k);
          return {
            k,
            cell: k.cell,
            w: 0.34,
            a,
            col,
            over: c => {
              if (!s.num || !col) return;
              const T = k.strands;
              for (const z of col.arcs) {
                const S = T[z.k],
                  l = (((z.b - z.a) % S.len) + S.len) % S.len || S.len,
                  m = onStrand(S, z.a + l / 2).p;
                pill(c, m, String(z.v), HOT, '#2b0d06', 13);
              }
            },
          };
        },
        live: (s, r) => {
          const [p, q] = CV.fraction(r.a),
            nest = r.a
              .slice(0, -1)
              .reverse()
              .reduce((t, v) => `${v} + ${frac('1', t)}`, String(r.a[r.a.length - 1])),
            d = CV.determinant(r.k),
            odd = p % 2n;
          return `<p>${nest}${r.a.length > 1 ? ` = ${frac(p, q)}` : ''}</p><p class="ok">${p} from the fraction, and ${d} counted on the drawing</p><p>${p} is ${odd ? 'odd: one closed strand' : 'even: two closed strands'}, and there ${r.k.strands.length == 1 ? 'is 1' : `are ${r.k.strands.length}`}.</p>${s.num ? (r.col ? `<p class="dim">The arcs are numbered modulo ${r.col.n}. At every crossing, twice the upper number equals the sum of the two lower ones.</p>` : '<p class="dim">This is a plain loop, and all its arcs must have the same number.</p>') : ''}`;
        },
        say: () => `<p>Take four strings. Twist the middle pair, then the top pair, then the middle pair again, and join the ends. Conway noticed that the numbers of twists belong together in one continued fraction.</p>
${eq(`${frac(V('p'), V('q'))} = ${V('a')} + ${frac('1', `${V('b')} + ${frac('1', `${V('c')} + …`)}`)}`, `strands = 1 if ${V('p')} is odd, 2 if ${V('p')} is even`)}
<p>So Euclid’s algorithm, which counted the strands of a mat, now works backwards: its quotients are the twists. For 8/3 they are 2, 1, 2, because 8 = 2 · 3 + 2, 3 = 1 · 2 + 1 and 2 = 2 · 1.</p>
<p>The top number can be found again on the finished drawing, by someone who does not know how it was made. Give every arc a number so that at each crossing twice the upper one equals the sum of the two lower ones, counted modulo ${V('n')}. If ${V('n')} is prime, more than one number can be used exactly when ${V('n')} divides ${V('p')}.</p>
${more('When two fractions give the same knot', `<p>Schubert proved in 1956 that ${V('p')}/${V('q')} and ${V('p')}′/${V('q')}′ give the same knot exactly when ${V('p')} = ${V('p')}′ and either ${V('q')} ≡ ${V('q')}′ or ${V('qq')}′ ≡ 1 (mod ${V('p')}). Mirror images count as different here.</p><p>The twists 3 1 2 give 11/3, and read from the other end, 2 1 3, they give 11/4. It is the same knot, and indeed 3 · 4 = 12 ≡ 1 (mod 11).</p>`)}`,
        go: (s, r) => ['knots', { kind: 'frac', frac: r.a.join(' ') }],
      },

      {
        nav: 'Three waves',
        t: 'A knot from three waves',
        lead: 'Give each direction of space its own wave, then drag to look at the knot from another side.',
        init: () => ({ kind: 'cheb', a: 3, b: 5, c: 7, M: null }),
        ctl: s =>
          pick(
            'kind',
            [
              ['cheb', 'Chebyshev'],
              ['liss', 'Lissajous'],
              ['torus', 'Torus'],
            ],
            s.kind,
          ) +
          (s.kind == 'torus'
            ? slide('a', 'Round the ring', 2, 8, s.a) + slide('b', 'Round the tube', 2, 9, s.b)
            : slide('a', 'Across <var>a</var>', 3, 7, s.a) +
              slide('b', 'Up <var>b</var>', 3, 9, s.b) +
              slide('c', 'Towards you <var>c</var>', 3, 23, s.c)),
        draw: s => {
          const key = ['s', s.kind, s.a, s.b, s.kind == 'torus' ? '' : s.c].join(),
            pic = once(key, () =>
              INS.knots.build({
                ...INS.knots.fresh(),
                view: 'space',
                ...(s.kind == 'cheb'
                  ? { kind: 'cheb', ca: s.a, cb: s.b, cc: s.c }
                  : s.kind == 'liss'
                    ? { kind: 'liss', la: s.a, lb: s.b, lc: s.c }
                    : { kind: 'torus', tp: s.a, tq: s.b }),
              }),
            );
          if (pic.error)
            return {
              pic,
              k: { strands: [], crossings: [] },
              hide: true,
              box: [-200, -150, 200, 150],
              over: c => {
                label(c, [0, -10], 'Two of these numbers share a factor,', DIM, 14);
                label(c, [0, 12], 'so the curve runs over itself.', DIM, 14);
              },
            };
          const F = once(key + 'f', () => {
            const L =
              s.kind == 'torus' ? CV.torusKnot(s.a, s.b) : s.kind == 'cheb' ? CV.chebyshev(s.a, s.b, s.c) : pic.strands;
            return CV.shadow(L);
          });
          return { ...figure3(pic, s.M || SF.one(), { w: 0.36, colors: [INK, HOT, '#7fc8c0', '#e3b04b'] }), F };
        },
        ...spin,
        live: (s, r) => {
          if (!r.F) return '';
          const n = r.F.crossings.length,
            turn = alternate(r.F.strands),
            a = s.a,
            b = s.b;
          return s.kind == 'torus'
            ? `${both(K.gcd(a, b), r.F.strands.length, `gcd(${a}, ${b}) gives`)}<p>${n} crossings seen from above. No drawing has fewer than ${min(a * (b - 1), b * (a - 1))}.</p>`
            : `<p class="ok">Crossings from the front: ${s.kind == 'cheb' ? `(${a} − 1)(${b} − 1) / 2 = ${((a - 1) * (b - 1)) / 2}` : `2 · ${a} · ${b} − ${a} − ${b} = ${2 * a * b - a - b}`}, and ${n} in the drawing</p><p>${turn ? 'From the front, the strand goes over and under in turn all the way.' : 'From the front, the strand does not always take turns.'}</p>${s.kind == 'cheb' && a * b - a - b == s.c ? `<p class="dim">Here ${V('c')} = ${V('ab')} − ${V('a')} − ${V('b')}.</p>` : ''}`;
        },
        say: () => `<p>Seen from the front, two waves make the curve and the third decides which strand is nearer. No rule for over and under is needed: depth settles it.</p>
${eq(`Lissajous: ${V('x')} = cos(${V('at')} + ${V('φ')}), ${V('y')} = cos(${V('bt')} + ${V('ψ')}), ${V('z')} = cos ${V('ct')}`, `Chebyshev: ${V('x')} = ${V('T')}<sub>a</sub>(${V('t')}), ${V('y')} = ${V('T')}<sub>b</sub>(${V('t')}), ${V('z')} = ${V('T')}<sub>c</sub>(${V('t')} + ${V('φ')})`)}
<p>${V('T')}<sub>n</sub> is the polynomial that turns cos ${V('u')} into cos ${V('nu')}, so inside a box the two kinds look alike. A Chebyshev curve does not come back, though. Its two ends run off, and the lab joins them outside the drawing.</p>
<p>That small difference matters. The trefoil and the figure eight are not Lissajous knots. But Koseleff and Pecker proved that every knot is a Chebyshev knot for some choice of the three numbers and the shift ${V('φ')}. They also showed that with ${V('c')} = ${V('ab')} − ${V('a')} − ${V('b')} and no shift, the front view goes over and under in turn. Try 3, 5, 7 or 4, 5, 11.</p>
${more('Why the trefoil is not a Lissajous knot', '<p>Three single waves force so much symmetry on a knot that a certain number, the Arf invariant, must be 0. For the trefoil and for the figure eight it is 1. Bogle, Hearst, Jones and Stoilov showed this in 1994.</p>')}
${more('Torus knots', `<p>A strand that runs ${V('p')} times round a ring while it runs ${V('q')} times round the tube closes up into gcd(${V('p')}, ${V('q')}) strands. The fewest crossings any drawing of a torus knot can have is the smaller of ${V('p')}(${V('q')} − 1) and ${V('q')}(${V('p')} − 1).</p>`)}
<p class="dim">The lab leaves the shift at 0, so it shows only some of the Chebyshev knots.</p>`,
        go: s => [
          'knots',
          s.kind == 'cheb'
            ? { kind: 'cheb', ca: s.a, cb: s.b, cc: s.c }
            : s.kind == 'liss'
              ? { kind: 'liss', la: s.a, lb: s.b, lc: s.c }
              : { kind: 'torus', tp: s.a, tq: s.b },
        ],
      },

      {
        nav: 'One line',
        t: 'One line that fills a shape',
        lead: 'Follow the line from its start. It goes in, comes back out and never crosses itself.',
        init: () => ({ sh: 'bean', d: 22, u: 100, rings: false }),
        ctl: s =>
          pick(
            'sh',
            [
              ['heart', 'Heart'],
              ['bean', 'Bean'],
              ['star', 'Star'],
            ],
            s.sh,
          ) +
          slide('d', 'Spacing <var>d</var>', 14, 40, s.d) +
          slide('u', 'Follow it', 1, 100, s.u) +
          tick('rings', 'Show the rings it was made from', s.rings),
        draw: s => {
          const P = FORM[s.sh],
            L = once('f' + s.sh + s.d, () => {
              const l = FL.fermat([P], [], s.d, { steps: 40 })[0],
                h = max(s.d / 5.5, 1.2),
                f = FL.field([P], [], h, (0.28 * s.d) / h),
                R = [];
              let deep = 0;
              for (const v of f.D) deep = max(deep, v);
              for (let i = 0; (i + 0.5) * l.gap < deep; i++) R.push(...FL.levels(f, (i + 0.5) * l.gap));
              const Q = l.pts,
                z = Q.length,
                bend = Q.map((p, i) => {
                  if (K.distTo(P, p, true) > 0.95 * l.gap) return 0;
                  const a = Q[(i - 4 + z) % z],
                    b = Q[(i + 4) % z];
                  return 1 - hypot(b[0] - a[0], b[1] - a[1]) / ((8 * l.gap) / 4.5);
                }),
                from = bend.indexOf(max(...bend));
              return { ...l, pts: Q.slice(from).concat(Q.slice(0, from)), R, len: lenOf(Q), cross: FL.knots(Q) };
            }),
            n = L.pts.length,
            m = max(2, round((n * s.u) / 100));
          return {
            L,
            area: areaOf(P),
            box: [-200, -190, 200, 190],
            hide: true,
            k: { strands: [], crossings: [] },
            over: c => {
              c.lineJoin = c.lineCap = 'round';
              c.strokeStyle = DIM;
              c.lineWidth = 1.4;
              c.beginPath();
              P.forEach(p => c.lineTo(...p));
              c.closePath();
              c.stroke();
              if (s.rings) {
                c.strokeStyle = HOT;
                c.lineWidth = 1.6;
                c.beginPath();
                for (const r of L.R) {
                  r.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
                  c.closePath();
                }
                c.stroke();
              }
              const w = L.gap * (s.rings ? 0.18 : 0.5),
                step = max(6, round(n / 90));
              for (let i = 0; i < m - 1; i += step) {
                const t = i / n,
                  mix = (a, b) => round(a + (b - a) * t);
                c.strokeStyle = `rgb(${mix(243, 127)},${mix(231, 200)},${mix(201, 192)})`;
                c.lineWidth = w;
                c.beginPath();
                for (let j = i; j <= min(m - 1, i + step); j++) c.lineTo(...L.pts[j]);
                if (m == n && i + step >= n - 1) c.lineTo(...L.pts[0]);
                c.stroke();
              }
              const e = L.pts[m == n ? 0 : m - 1];
              for (const [p, col] of [
                [L.pts[0], INK],
                [e, HOT],
              ]) {
                c.beginPath();
                c.arc(p[0], p[1], max(5, w * 0.62), 0, TAU);
                c.fillStyle = col;
                c.strokeStyle = '#081e22';
                c.lineWidth = 1.6;
                c.fill();
                c.stroke();
              }
            },
          };
        },
        live: (s, r) =>
          `<p>Length × spacing = ${round(r.L.len).toLocaleString('en')} × ${+r.L.gap.toFixed(1)} = ${round(r.L.len * r.L.gap).toLocaleString('en')}</p><p>Area of the shape = ${round(r.area).toLocaleString('en')}, so the line covers ${round((100 * r.L.len * r.L.gap) / r.area)}%</p><p class="ok">One closed line, and it ${r.L.cross ? 'crosses itself' : 'never crosses itself'}</p>`,
        say: () => `<p>A plotter, a 3D printer or a sewing machine works best when it never has to stop. This line fills the whole shape in one go, with gentle bends almost everywhere. Zhao and colleagues published the idea for 3D printing in 2016.</p>
<ol><li>Draw rings inside the shape at the distances ${V('d')}/2, 3${V('d')}/2, 5${V('d')}/2 and so on from the outline.</li><li>Cut every ring once and lead its end into the next ring but one. The odd rings become a spiral that runs in, the even rings one that runs back out. Fermat discussed this double spiral in 1636. Its two ends lie side by side on the outside.</li><li>Where the shape has a waist, the inner rings split into separate pockets. Each pocket gets a double spiral of its own, and because its ends lie side by side, it can be spliced into the ring around it.</li><li>Let neighbouring stretches push each other apart until the spacing is even.</li></ol>
${eq(`length ≈ area / ${V('d')}`)}
<p>A line of width ${V('d')} sweeps an area of length times ${V('d')}, which is the check above.</p>
${more('The other single line: a maze', '<p>Lay square cells over the shape, join them by a random tree and walk once round the tree, always keeping it on the same side. The walk passes every quarter of every cell exactly once and ends where it began. In the lab this is the pattern called Maze.</p>')}
<p>Both lines can also carry a plait of two to four strands.</p>`,
        go: s => [
          'draw',
          {
            cell: clamp(round((s.d * 1.55) / 0.78), 12, 90),
            o: [
              {
                mode: 'area',
                closed: true,
                pat: 'spiral',
                pts: FPTS[s.sh].map(p => [p[0] * 1.55, p[1] * 1.55, ...(p[2] ? [1] : [])]),
              },
            ],
          },
        ],
      },

      {
        nav: 'Grammar',
        t: 'Patterns that grow by rules',
        lead: 'Apply the rules one by one. Every rule only puts up walls inside a panel.',
        init: () => ({ seed: 17, n: 2 }),
        ctl: s => {
          const g = growth(s);
          return slide('n', 'Rules applied', 0, g.steps.length, min(s.n, g.steps.length)) + act('dice', 'Grow another');
        },
        act: (a, s) => {
          s.seed = 1 + floor(Math.random() * 9999);
          s.n = growth(s).steps.length;
          s.fresh = true;
        },
        draw: s => {
          if (s.fresh) {
            s.fresh = false;
            $('fctl').innerHTML = nth('Grammar').ctl(s);
          }
          const g = growth(s),
            n = min(s.n, g.steps.length),
            k = once('g' + s.seed + '.' + n, () =>
              K.weave({ cell: C, objects: [g.object], walls: g.steps.slice(0, n).flatMap(z => z.walls) }),
            );
          return {
            k,
            cell: C,
            w: 0.32,
            g,
            n,
            over: c => {
              c.lineCap = 'round';
              g.steps.slice(0, n).forEach((z, j) => {
                c.strokeStyle = j == n - 1 ? HOT : 'rgba(255,122,92,.42)';
                c.lineWidth = 6;
                c.beginPath();
                for (const w of z.walls) {
                  c.moveTo(...w.a);
                  c.lineTo(...w.b);
                }
                c.stroke();
              });
            },
          };
        },
        live: (s, r) =>
          `<ol class="rules">${r.g.steps.map((z, i) => `<li${i < r.n ? (i == r.n - 1 ? ' class="on"' : '') : ' class="off"'}>${z.text.replace(/\bP\b/g, V('P'))}</li>`).join('')}</ol>${both(K.count(r.k.graph), r.k.strands.length, 'A matrix gives')}`,
        say: () => `<p>A grammar builds sentences by replacing words. This one replaces panels. It starts with a full mat ${V('P')} and rewrites it with four rules.</p>
${eq(`${V('P')} → frame(${V('w')}, ${V('P')})`, `${V('P')} → ${V('P')} | ${V('P')}`, `${V('P')} → bar`, `${V('P')} → corners`)}
<p>The first puts a border of width ${V('w')} round a smaller panel, the second sets two panels side by side, and the last two finish a panel with a motif. Every copy of a panel is rewritten in the same way, which keeps the mirror symmetry.</p>
<p>Whatever the rules do, the result is a proper knot. A wall only opens crossings, and an opened crossing leaves every strand closed, as in the lesson on gaps.</p>
<p>Drewes and Klempien-Hinrichs described Celtic knotwork by such grammars in 2000, with a program written in Java. These four rules are the lab’s own.</p>`,
        go: s => ['grammar', { seed: s.seed, rows: 11, cols: 11, depth: 3 }],
      },

      {
        group: 'Straight strands',
        nav: 'Stars',
        t: 'A star pattern is a knot with straight strands',
        lead: 'Change the tiles and the angle. The strands take other ways between the crossings, but the crossings stay where they are.',
        init: () => ({ net: '488', a: 67.5, tiles: true }),
        ctl: s =>
          pick(
            'net',
            [
              ['basket', 'Squares'],
              ['hex', 'Hexagons'],
              ['488', 'Octagons'],
              ['4612', 'Twelve sides'],
            ],
            s.net,
          ) +
          slide('a', 'Contact angle <var>θ</var>', 30, 80, s.a, 0.5) +
          tick('tiles', 'Show the tiles', s.tiles),
        draw: s => {
          const cell = { basket: 52, hex: 48, 488: 43, 4612: 35 }[s.net],
            n = { basket: 4, hex: 6, 488: 8, 4612: 12 }[s.net],
            R = once(
              'land' + cell,
              () =>
                K.ground(
                  [
                    {
                      mode: 'area',
                      closed: true,
                      pts: Array.from({ length: 12 }, (_, i) => [160 * cos((i * PI) / 6), 160 * sin((i * PI) / 6)]),
                    },
                  ],
                  cell,
                )[0],
            ),
            k = once(['star', s.net, s.a].join(), () => FL.stars(R, { net: s.net, cell, angle: +s.a })),
            side = k.graph.E[0].l,
            h = side / 2 / Math.tan(PI / n);
          let near_ = Infinity;
          for (const z of k.strands)
            if (!z.top) for (const b of z.bez) near_ = min(near_, hypot(...b[0]), hypot(...b[3]));
          return {
            k,
            n,
            h,
            cell,
            w: 0.3,
            colors: [INK, HOT, '#7fc8c0', '#e3b04b'],
            box: [-180, -178, 180, 178],
            near: near_,
            rule: (h * cos((s.a * PI) / 180)) / cos((s.a * PI) / 180 - PI / n),
            over: c => {
              if (!s.tiles) return;
              c.lineCap = 'round';
              c.strokeStyle = GOLD;
              c.lineWidth = 1.5;
              c.beginPath();
              for (const e of k.graph.E) {
                c.moveTo(...k.graph.V[e.a]);
                c.lineTo(...k.graph.V[e.b]);
              }
              c.stroke();
              c.fillStyle = GOLD;
              for (const x of k.crossings) {
                c.beginPath();
                c.arc(x.p[0], x.p[1], 2.6, 0, TAU);
                c.fill();
              }
            },
          };
        },
        live: (s, r) => {
          const star = s.a > 180 / r.n + 0.01,
            alt = r.k.strands.every(z => z.passes.every((p, i) => !i || p.over != z.passes[i - 1].over));
          return `${star ? `<p>In the middle tile the strands turn ${r.rule.toFixed(1)} from its centre. Measured on the drawing: ${r.near.toFixed(1)}.</p>` : `<p>Here ${V('θ')} is no more than 180° / ${r.n}, so the strands stay close to the corners and no star appears.</p>`}<p class="ok">${r.k.crossings.length} crossings, ${alt ? 'over and under in turn along every strand' : 'but not in turn'}</p>`;
        },
        say: s => `<p>The first lesson puts a crossing in the middle of every link of a graph. Take tiles that fit together without gaps, use their sides as the links, and draw the strands as straight as possible: that gives the star patterns of Islamic art. E. H. Hankin described the construction in 1925 after studying buildings in India.</p>
<ol><li>From the middle of every side send two rays into the tile, each at the angle ${V('θ')} to the side.</li><li>Every ray stops where it meets the ray from the next side. There the strand turns.</li><li>At the middle of a side the two strands run straight on into the next tile. One goes over and one under, as in every knot in this lab.</li></ol>
${eq(`${V('r')} = ${V('h')} cos ${V('θ')} / cos(${V('θ')} − 180°/${V('n')})`)}
<p>This is how far from its centre the strands turn in a tile with ${V('n')} sides. ${V('h')} is the distance from the centre to a side. A larger angle brings the turns closer to the centre and makes the star sharper.</p>
<p>Some angles are special. At 45° on squares every ray meets the next one head on, and the pattern becomes the plain weave of a basket. At 30° on hexagons it becomes kagome, the open weave of three directions.</p>
<p>In Draw the pattern is laid into any outline and cut off there. A frame covers the ends.</p>`,
        go: s => [
          'draw',
          {
            o: [
              {
                mode: 'area',
                closed: true,
                pat: { basket: 'basket', hex: 'kagome', 488: 'star8', 4612: 'star12' }[s.net],
                ang: +s.a,
                pts: Array.from({ length: 12 }, (_, i) => [260 * cos((i * PI) / 6), 260 * sin((i * PI) / 6)]),
              },
            ],
            cell: { basket: 52, hex: 48, 488: 43, 4612: 35 }[s.net],
          },
        ],
      },

      {
        group: 'Research',
        nav: 'What you may draw',
        t: 'What you may draw',
        refs: true,
        page: () => rights(),
        lead: 'Old patterns and mathematics are free for everyone. A finished design by somebody else may not be.',
      },
      {
        nav: 'Research map',
        t: 'What is built and what is still open',
        refs: true,
        lead: 'Published methods for curves, knots and woven patterns, looked up in December 2026. “None found” means that this search found none, not that none exists.',
      },
    ];

  const WHEEL = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [5, 0],
      [5, 1],
      [5, 2],
      [5, 3],
      [5, 4],
    ],
    FPTS = {
      heart: [
        [0, -85, 1],
        [76, -153],
        [166, -85],
        [143, 17],
        [71, 102],
        [0, 170, 1],
        [-71, 102],
        [-143, 17],
        [-166, -85],
        [-76, -153],
      ],
      bean: [
        [-165, -20],
        [-120, -125],
        [0, -150],
        [70, -80],
        [150, -40],
        [172, 60],
        [95, 145],
        [-10, 120],
        [-60, 60],
        [-130, 75],
      ],
      star: Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 ? 92 : 184,
          a = (i * PI) / 5 - PI / 2;
        return [r * cos(a), 12 + r * sin(a), 1];
      }),
    };
  const FORM = Object.fromEntries(
    Object.entries(FPTS).map(([k, pts]) => [k, K.outline({ mode: 'area', closed: true, pts }).map(p => [p[0], p[1]])]),
  );
  const FRZ = [
    ['Repeat', 'All waves are allowed.'],
    ['Half-turns', 'Sines only.'],
    ['Long mirror', 'Any waves, with a second rope as the reflection.'],
    ['Upright mirrors', 'Sines across, cosines up and down.'],
    ['Both mirrors', 'Upright mirrors in one rope, and a second rope as its reflection.'],
    ['Glide + mirrors', 'Even sines across, odd sines up and down.'],
    ['Glide', 'Even waves across, odd waves up and down.'],
  ];
  const growth = s =>
    once(
      'G' + s.seed,
      () => INS.grammar.build({ ...INS.grammar.fresh(), rows: 11, cols: 11, depth: 3, seed: s.seed }).g,
    );
  const crossed = (P, E) =>
    E.some(([a, b], i) =>
      E.some(([c, d], j) => {
        if (j <= i || a == c || a == d || b == c || b == d) return false;
        const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
        return o(P[a], P[b], P[c]) != o(P[a], P[b], P[d]) && o(P[c], P[d], P[a]) != o(P[c], P[d], P[b]);
      }),
    );
  const way = (k, x) => {
    const S = k.strands[x.over.k],
      p = S.passes.find(p => p.over && abs(p.s - x.over.s) < 1e-6),
      b = S.bez[p.b % S.bez.length];
    return [b[1][0] - b[0][0], b[1][1] - b[0][1]];
  };
  function petals(s) {
    const q = max(62, 13 * s.n),
      base = s.mir
        ? [
            [0, -q],
            [58, -q - 108],
            [0, -q - 223],
          ]
        : [
            [-16, -q],
            [70, -q - 88],
            [38, -q - 223],
          ],
      out = [];
    for (let i = 0; i < s.n; i++)
      for (const m of s.mir ? [0, 1] : [0]) {
        const a = (i * TAU) / s.n,
          f = p => {
            const x = m ? -p[0] : p[0];
            return [x * cos(a) - p[1] * sin(a), x * sin(a) + p[1] * cos(a)];
          };
        out.push({ mode: 'line', n: 2, closed: false, pts: base.map(f) });
      }
    out.push({
      mode: 'line',
      n: 4,
      closed: true,
      pts: poly(s.n * Math.ceil(12 / s.n), t => [(q + 113) * sin(t), -(q + 113) * cos(t)]),
    });
    return out;
  }
  function ROPE(ty) {
    const p = [null, ...INS.ropes.presets.map(v => v[1])].find(v => v && v.kind != 'rosette' && v.type == ty),
      e = CV.EASY[ty];
    const { K: k, x, y, lift } = p || e;
    return { type: ty, K: k, x, y, ...(lift != null ? { lift } : {}) };
  }
  function net(c, pic, M) {
    // the tiles of a surface: every side in short straight steps
    const k = pic.mesh.k,
      V_ = pic.mesh.V,
      at = v => {
        const w = SF.apply(M, v);
        if (k == 1) {
          const f = 4.6 / (4.6 - w[2]);
          return [RS * w[0] * f, RS * w[1] * f, w[2]];
        }
        const f = k ? RD / (1 + w[2]) : pic.zoom;
        return [w[0] * f, w[1] * f, 1];
      };
    c.strokeStyle = HOT;
    c.lineWidth = 1.6;
    c.beginPath();
    for (const e of pic.w.E) {
      const a = V_[e.a],
        b = V_[e.b];
      let on = false;
      for (let i = 0; i <= 6; i++) {
        const t = i / 6,
          v = [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t),
          l =
            k == 0
              ? 1
              : Math.sqrt(
                  abs(k == 1 ? v[0] * v[0] + v[1] * v[1] + v[2] * v[2] : v[2] * v[2] - v[0] * v[0] - v[1] * v[1]),
                ),
          p = at(v.map(x => x / l));
        if (k == 1 && p[2] < -0.05) {
          on = false;
          continue;
        }
        on ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]);
        on = true;
      }
    }
    c.stroke();
  }
  function angles(g) {
    // at every crossing that is not too small, the angle at which the middle lines of the two strands meet
    const at = new Map();
    g.strands.forEach(s =>
      s.cross.forEach(c => {
        const n = s.X.length,
          i = round(c.i),
          z = (A, j) => A[(i + j + n) % n],
          d = A => -25 * A[i] + 48 * z(A, 1) - 36 * z(A, 2) + 16 * z(A, 3) - 3 * z(A, 4);
        if (s.S[i] < 0.2) return;
        const l = at.get(c.e) || [];
        l.push([d(s.X), d(s.Y)]);
        at.set(c.e, l);
      }),
    );
    return [...at.values()]
      .filter(l => l.length == 2)
      .map(([u, v]) => {
        const t = (atan2(abs(u[0] * v[1] - u[1] * v[0]), abs(u[0] * v[0] + u[1] * v[1])) * 180) / PI;
        return t;
      });
  }

  /* ---------- the research map: [title, tag, open?, text, links] under each heading ---------- */
  const MAP = [
    [
      'In the lab, with no browser tool found',
      [
        [
          'Weaves on curved sheets',
          'Weave, and Hyperbolic in a knot picture',
          0,
          'Dunham carried Celtic patterns to the tilings of the hyperbolic plane and the ball in 2000. The search found viewers for such tilings, but none that weaves.',
          [
            ['Dunham 2000', 'https://www.d.umn.edu/~ddunham/dunbrid00.pdf'],
            ['A tiling viewer', 'https://github.com/andrizre/hyperbolic-tiling-explorer'],
          ],
        ],
        [
          'Weaves pressed into any outline',
          'Knot picture, Hyperbolic',
          0,
          'Dunham’s weave sent through Riemann’s map from a disc to the shape you draw. The two parts are published; putting them together for knotwork is the lab’s own step.',
          [['Amano 1994', 'https://portal.mardi4nfdi.de/wiki/Item:Q1344346']],
        ],
        [
          'Rope borders and rosettes',
          'Ropes',
          0,
          'Waves chosen so that the rope must have a given symmetry. The program that came with the paper was a Java applet.',
          [['Farris and Rossing 1999', 'https://scholarcommons.scu.edu/math_compsci/6/']],
        ],
        [
          'Baskets on any mesh',
          'Weave, Model',
          0,
          'Twist the sides of a mesh and an alternating weave wraps it. The authors’ program, TopMod, runs on the desktop.',
          [
            ['Akleman and others 2009', 'https://doi.org/10.1145/1531326.1531384'],
            ['Their papers', 'https://people.tamu.edu/~ergun/research/topology/papers.html'],
          ],
        ],
        [
          'One spiral line that fills a shape',
          'Knot picture, Spiral',
          0,
          'Connected Fermat spirals, invented for 3D printing. Versions in Python and C++ turned up. Steering a 3D printer this way is patented in the United States and China; this lab only draws.',
          [
            ['Zhao and others 2016', 'https://haisenzhao.github.io/CFS/index.html'],
            ['The patent', 'https://patents.google.com/patent/US10639850B2/en'],
            ['A version in Python', 'https://github.com/ejbosia/connected-fermat-spirals'],
          ],
        ],
        [
          'Star patterns in a freehand outline',
          'Knot picture, Stars, Basket or Kagome',
          0,
          'Hankin’s rays on regular tiles, cut off by the shape you draw and finished with a frame. None of the flat star tools that turned up fills an outline drawn by hand.',
          [
            ['Kaplan’s thesis', 'https://cs.uwaterloo.ca/~csk/other/phd/kaplan_diss_starpatterns_print.pdf'],
            ['Najm', 'https://github.com/estemirza/najm'],
          ],
        ],
        [
          'Log-aesthetic curves',
          'Splines',
          0,
          'Curves with a straight log-curvature graph. No JavaScript library for them turned up.',
          [
            ['Miura 2006', 'https://www.jstage.jst.go.jp/article/jspe/72/7/72_7_857/_article/-char/en'],
            ['Yoshida and Saito 2006', 'https://link.springer.com/article/10.1007/s00371-006-0076-5'],
            ['Nagy and others 2021', 'https://arxiv.org/abs/2105.09762'],
          ],
        ],
        [
          'Grammars for knotwork',
          'Grammar',
          0,
          'Rules that rewrite a panel until a design is finished. TREEBAG, a Java program, draws them.',
          [['Drewes and Klempien-Hinrichs 2000', 'https://researchr.org/publication/DrewesK00']],
        ],
      ],
    ],
    [
      'In the lab, and not checked for other browser tools',
      [
        [
          'Rational knots, pretzels, braids and cables',
          'Knots',
          0,
          'Knots built from a list of numbers. The determinant is checked on every drawing.',
          [['Kauffman and Lambropoulou 2003', 'https://arxiv.org/abs/math/0212011']],
        ],
        [
          'Knots from waves',
          'Knots',
          0,
          'Lissajous and Chebyshev curves in space. Not every knot is a Lissajous knot, but every knot is a Chebyshev knot once the third wave may be shifted.',
          [
            ['Koseleff and Pecker 2011', 'https://arxiv.org/pdf/0812.1089'],
            ['Hoste and Zirbel 2006', 'https://arxiv.org/pdf/math/0605632'],
          ],
        ],
      ],
    ],
    [
      'In the lab from the start',
      [
        [
          'Medial graphs',
          'Lessons 1, 2 and 9',
          0,
          'Any graph turns into a knot with a crossing on every link. This is how the knot pictures here are made.',
          [
            ['Kaplan and Cohen 2003', 'https://diglib.eg.org/handle/10.2312/EGWR.EGWR03.009-019'],
            ['Gross and Tucker 2011', 'https://www.cs.columbia.edu/~gross/research/CeltFrameGT-DCG.pdf'],
          ],
        ],
        [
          'Plaits with cut crossings',
          'Lessons 3, 4 and 7',
          0,
          'The craftsman’s way, described by Allen, Bain and Cromwell. Fisher and Mellor counted the strands of mats, rings and borders.',
          [
            ['Fisher and Mellor', 'https://www.mi.sanu.ac.rs/vismath/fisher'],
            ['Seaton 2026', 'https://arxiv.org/abs/2602.00178'],
          ],
        ],
        [
          'Mirror curves',
          'Lessons 3 and 7',
          0,
          'Light running at 45 degrees between two-sided mirrors, as in the sona of Angola and the kolam of Tamil Nadu. It gives the same patterns as cutting crossings.',
          [
            ['Jablan and others 2011', 'https://arxiv.org/abs/1106.3784'],
            ['Hemmer 2026', 'https://arxiv.org/abs/2609.16533'],
          ],
        ],
        [
          'Curves that already cross',
          'Lesson 5',
          0,
          'Start from the string itself instead of a graph. CelticGraph bends such drawings as gently as it can; the lab keeps your line as drawn.',
          [['CelticGraph 2023', 'https://arxiv.org/abs/2309.02852']],
        ],
        [
          'Tiles',
          'Lesson 7',
          0,
          'Knots laid from a few kinds of tile. Every such design can be made by choosing which crossings of a grid to open.',
          [
            ['The game Celtic! 2026', 'https://link.springer.com/article/10.1007/s00236-026-00533-2'],
            ['Jablan and others 2011', 'https://arxiv.org/abs/1106.3784'],
          ],
        ],
      ],
    ],
    [
      'Still open: published ideas with no browser version found',
      [
        [
          'Islamic stars off the flat page',
          'Open',
          1,
          'Hankin’s star patterns have many flat browser tools. None was found for the ball or the hyperbolic plane. The tilings in this lab would carry them.',
          [['Kaplan’s thesis', 'https://cs.uwaterloo.ca/~csk/other/phd/kaplan_diss_starpatterns_print.pdf']],
        ],
        [
          'Weaves on irregular hyperbolic tilings',
          'Open',
          1,
          'Dunham lists knot patterns that are not based on regular tilings as future work.',
          [['Dunham 2000', 'https://archive.bridgesmathart.org/2000/bridges2000-13.pdf']],
        ],
        [
          'Woven wallpapers from waves',
          'Open',
          1,
          'Rope borders repeat in one direction. Farris and Rossing ask for examples that repeat in two.',
          [['Farris and Rossing 1999', 'https://scholarcommons.scu.edu/math_compsci/6/']],
        ],
        [
          'Twill on a mesh',
          'Open',
          1,
          'Over two, under two, as in jeans, on a curved surface. The same group described it in 2011.',
          [['Akleman and others', 'https://people.tamu.edu/~ergun/research/topology/papers.html']],
        ],
        [
          'Round drawings from a knot’s code',
          'Open',
          1,
          'Pack circles for every arc, crossing and region, and the knot appears in circular arcs. A program in C++ does it.',
          [
            ['Kindermann and others 2017', 'https://arxiv.org/abs/1708.09819'],
            ['draw, in C++', 'https://www.layer8.co.uk/maths/draw/index.htm'],
          ],
        ],
        [
          'Grammars for key patterns',
          'Open',
          1,
          'The straight-lined cousins of knotwork, grown from tiles that slope at 45 degrees.',
          [
            [
              'Klempien-Hinrichs and von Totth',
              'http://www.sfb637.uni-bremen.de/pubdb/repository/SFB637-A4-09-005-IIA.pdf',
            ],
          ],
        ],
      ],
    ],
    [
      'Not built here, because good browser tools exist',
      [
        [
          'Smooth curves through points',
          'Go there',
          2,
          'Yuksel’s curves with matching bending, and Levien’s hyperbeziers.',
          [
            ['Yuksel', 'https://www.cemyuksel.com/research/interpolating_curves/'],
            ['Levien', 'https://linebender.org/blog/hyperbezier/'],
          ],
        ],
        [
          'Drawing and naming knots',
          'Go there',
          2,
          'KnotFolio reads a drawing and works out what knot it is. Knottingham edits knot diagrams and exports them.',
          [
            ['KnotFolio', 'https://kmill.github.io/knotfolio/'],
            ['Knottingham', 'https://github.com/lennart-finke/knottingham'],
          ],
        ],
        [
          'Kolam, Islamic stars, growing curves',
          'Go there',
          2,
          'At least eight kolam tools and six for flat star patterns turned up, as well as many sketches of curves that grow or push themselves apart.',
          [
            ['Kolam engine', 'https://github.com/Karthikeyan-2001/kolam-engine'],
            ['Najm', 'https://github.com/estemirza/najm'],
            ['Differential growth', 'https://www.jasonwebb.io/differential-growth-experiments-in-javascript'],
            ['Repulsive curves', 'https://github.com/utof/repulsive-test2'],
          ],
        ],
      ],
    ],
    [
      'Left out because of patents',
      [
        [
          'κ-curves',
          'US 9,501,848',
          2,
          'Splines whose sharpest bends lie exactly on your points. Google Patents lists the patent as active until 14 April 2034.',
          [['The patent', 'https://patents.google.com/patent/US9501848B2/en']],
        ],
        [
          'Organic labyrinths',
          'US 7,928,983',
          2,
          'A curve that grows into a maze inside a shape. Google Patents lists it as active until 20 January 2030.',
          [['The patent', 'https://patents.google.com/patent/US7928983B2/en']],
        ],
      ],
    ],
  ];
  const card = ([t, tag, kind, d, src]) =>
    `<section class="ref"><h4>${t}</h4><p class="tag${kind == 1 ? ' no' : kind == 2 ? ' off' : ''}">${tag}</p><p>${d}</p><p class="src">${src.map(([a, u]) => `<a href="${u}" target="_blank" rel="noopener">${a}</a>`).join('')}</p></section>`;
  const FREE = [
    [
      'Free for everyone',
      [
        [
          'Old patterns',
          'Free',
          0,
          'Celtic and Insular interlace, kolam, Islamic stars, baskets and key patterns belong to no one. Copyright ends some decades after its maker has died, and these patterns are centuries older than that.',
          [],
        ],
        [
          'Mathematics',
          'Free',
          0,
          'Copyright covers the way something is expressed. It does not cover ideas, methods or mathematics, so knots, tilings and equations are open to all.',
          [
            ['TRIPS agreement, article 9', 'https://www.wto.org/english/docs_e/legal_e/27-trips_04_e.htm'],
            [
              'Thai Copyright Act, section 6',
              'https://www.ipthailand.go.th/images/3534/2564/Copyright/Copyright_Act_TH.pdf',
            ],
          ],
        ],
        [
          'What you draw here',
          'Yours',
          0,
          'Drawings stay in your browser until you save them. The lab claims no right in them.',
          [],
        ],
      ],
    ],
    [
      'Ask first, or stay away',
      [
        [
          'A finished design by somebody else',
          'Protected',
          2,
          'A modern panel, tattoo, embroidery chart or font can be protected even when old patterns went into it. In Thailand protection lasts for the maker’s life and fifty years more, for applied art twenty-five years; in many countries it lasts longer. Study it, then draw your own.',
          [
            [
              'Thai Copyright Act, sections 19 and 22',
              'https://www.ipthailand.go.th/images/3534/2564/Copyright/Copyright_Act_TH.pdf',
            ],
          ],
        ],
        [
          'Logos, characters and official emblems',
          'Protected',
          2,
          'They are protected in their own right, in whatever style they are drawn. A state emblem, such as Thailand’s Garuda, must not be used to make people think you hold it by right.',
          [['Garuda Emblem Act of Thailand', 'https://th.wikisource.org/wiki/พระราชบัญญัติเครื่องหมายครุฑพ่าห์_พ.ศ._2534']],
        ],
        [
          'Patented methods',
          'Look them up',
          2,
          'A patent covers a way of doing something, in the countries that granted it, for a limited time. One such method is in this lab: One spiral. It is patented in the United States and China for steering a 3D printer, so look into that before you sell printed work. Two other methods were left out, see the research map.',
          [
            ['One spiral: US 10,639,850', 'https://patents.google.com/patent/US10639850B2/en'],
            ['WIPO on patents', 'https://wipo.int/en/web/patents/'],
          ],
        ],
      ],
    ],
  ];
  const rights = () =>
    FREE.map(([h, L]) => `<h4 class="all">${h}</h4>${L.map(card).join('')}`).join('') +
    '<p class="all dim">Looked up in December 2026. This is general information and not legal advice; the rules differ from country to country. Ask a lawyer before you build a business on a design.</p>';
  const refs = () =>
    MAP.map(([h, L]) => `<h4 class="all">${h}</h4>${L.map(card).join('')}`).join('') +
    `<h4 class="all">Not looked up yet</h4><p class="all">Space-filling curves in a region, pictures drawn by the travelling salesman problem, stripe patterns, Apollonian gaskets, the hat and spectre tiles, Escher-like tiles, guilloche and Truchet tiles. Some of them are likely to have browser tools already.</p>
<p class="all dim">Google itself calls the patent dates an assumption, not a legal conclusion.</p>
<h4 class="all">Theory used in the lessons</h4><p class="all src"><a href="https://arxiv.org/abs/1408.6815" target="_blank" rel="noopener">Counting strands with a matrix: Silver and Williams 2014</a><a href="https://link.springer.com/content/pdf/10.1007/PL00009461.pdf" target="_blank" rel="noopener">Gauss codes: de Fraysseix and Ossona de Mendez 1999</a><a href="https://archive.bridgesmathart.org/2006/bridges2006-521.html" target="_blank" rel="noopener">Opening crossings: Wackrill 2006</a><a href="https://eudml.org/doc/208802" target="_blank" rel="noopener">Billiard knots: Jones and Przytycki 1998</a></p>`;

  /* ---------- the page ---------- */
  let ch = 0,
    S = CH.map(c => (c.init ? c.init() : {})),
    R = null,
    T = { k: 1, x: 0, y: 0 },
    held = false,
    want = 0;
  $('chap').innerHTML = CH.map(
    (c, i) => `${c.group ? `<h3>${c.group}</h3>` : ''}<button type="button" data-ch="${i}">${c.nav}</button>`,
  ).join('');
  const tabs = () => [...$('chap').querySelectorAll('[data-ch]')];
  function open(i) {
    ch = clamp(i, 0, CH.length - 1);
    const c = CH[ch];
    tabs().forEach((b, j) => {
      b.setAttribute('aria-current', j == ch ? 'page' : 'false');
      if (j == ch) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    $('les').className = c.refs ? 'refs' : '';
    cv.style.touchAction = c.down ? 'none' : 'pan-y';
    cv.style.cursor = c.down || c.tap ? 'pointer' : 'default';
    $('lh').innerHTML = `<h3>${c.t}</h3><p>${c.lead}</p>`;
    $('fctl').innerHTML = c.ctl ? c.ctl(S[ch]) : '';
    $('say').innerHTML =
      (c.refs ? (c.page || refs)() : c.say(S[ch])) +
      `<div class="go">${ch ? '<button type="button" data-go="-1">Previous</button>' : ''}${ch < CH.length - 1 ? `<button type="button" data-go="1">Next: ${CH[ch + 1].nav}</button>` : ''}</div>`;
    $('les').scrollTop = 0;
    book.scrollTop = 0;
    $('live').innerHTML = '';
    if (!c.refs) later();
    try {
      localStorage.setItem('knot2-ch', CH[ch].nav);
    } catch (e) {
      /* private window */
    }
  }
  const later = () => {
    if (!want)
      want = requestAnimationFrame(() => {
        want = 0;
        redraw();
      });
  };
  function redraw() {
    const c = CH[ch];
    if (c.refs || !book.open) return;
    R = c.draw(S[ch]);
    paint();
    const h = c.live(S[ch], R);
    if ($('live').innerHTML != h) $('live').innerHTML = h;
  }
  function paint() {
    const d = devicePixelRatio || 1,
      w = cv.clientWidth,
      h = cv.clientHeight;
    if (!w || !R) return;
    if (cv.width != round(w * d) || cv.height != round(h * d)) {
      cv.width = round(w * d);
      cv.height = round(h * d);
    }
    const P =
        R.k && !R.hide && R.k.strands.length
          ? K.plan(R.k, R.cell, st(R.w), R.thin && max(R.thin, K.thinner(R.k, R.cell, st(R.w))))
          : null,
      b = R.box || P.box,
      m = 14;
    T.k = min((w - 2 * m) / (b[2] - b[0]), (h - 2 * m) / (b[3] - b[1]), 2.4);
    T.x = w / 2 - ((b[0] + b[2]) / 2) * T.k;
    T.y = h / 2 - ((b[1] + b[3]) / 2) * T.k;
    const set = c => c.setTransform(T.k * d * (R.flip ? -1 : 1), 0, 0, T.k * d, (R.flip ? w - T.x : T.x) * d, T.y * d);
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = BG;
    cx.fillRect(0, 0, cv.width, cv.height);
    set(cx);
    if (R.shade) {
      cx.fillStyle = 'rgba(243,231,201,.24)';
      cx.fill(R.shade, 'evenodd');
    }
    if (P || R.on) {
      layer.width = cv.width;
      layer.height = cv.height;
      const l = layer.getContext('2d');
      set(l);
      l.lineCap = l.lineJoin = 'round';
      P ? K.paint(l, P, null) : R.on(l, T.k * d);
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.drawImage(layer, 0, 0);
      set(cx);
    }
    if (R.over) {
      if (R.flip) cx.setTransform(T.k * d, 0, 0, T.k * d, T.x * d, T.y * d);
      R.over(cx);
    }
  }
  const at = e => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left - T.x) / T.k, (e.clientY - r.top - T.y) / T.k];
  };
  let tap = null; // a tap counts when the finger lifts where it landed, so swiping over the picture scrolls the page instead
  cv.addEventListener('pointerdown', e => {
    const c = CH[ch];
    if (!R || !e.isPrimary) return;
    const p = at(e);
    if (c.down) {
      if (c.down(p, S[ch], R)) {
        e.preventDefault();
        held = true;
        cv.setPointerCapture(e.pointerId);
        later();
      }
    } else if (c.tap) tap = [e.clientX, e.clientY];
  });
  cv.addEventListener('pointermove', e => {
    const c = CH[ch];
    if (held && c.move && c.move(at(e), S[ch], R)) later();
  });
  for (const t of ['pointerup', 'pointercancel'])
    cv.addEventListener(t, e => {
      const c = CH[ch],
        z = tap;
      tap = null;
      if (z && t == 'pointerup' && hypot(e.clientX - z[0], e.clientY - z[1]) < 10 && c.tap(at(e), S[ch], R)) later();
      if (!held) return;
      held = false;
      if (c.up && c.up(S[ch])) later();
    });
  book.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (!k) return;
    S[ch][k] = e.target.type == 'checkbox' ? e.target.checked : +e.target.value;
    if (e.target.nextElementSibling) e.target.nextElementSibling.textContent = zero(e.target.dataset.z, e.target.value);
    later();
  });
  book.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset,
      c = CH[ch];
    if (d.ch) open(+d.ch);
    else if (d.go) open(ch + +d.go);
    else if (d.p) {
      S[ch][d.p] = d.v;
      $('fctl').innerHTML = c.ctl(S[ch]);
      later();
    } else if (d.a) {
      c.act(d.a, S[ch]);
      later();
    } else if (b.id == 'use') {
      const u = c.go(S[ch], R);
      book.close();
      knotPage.go(...u);
    }
  });
  $('learn').onclick = () => {
    book.showModal();
    let i = 0;
    try {
      const v = localStorage.getItem('knot2-ch') || '';
      i = /^\d+$/.test(v) ? +v + (v > 4) : CH.findIndex(c => c.nav == v);
    } catch (e) {
      /* private window */
    }
    open(max(0, i));
  };
  $('may').onclick = () => {
    $('exp').close();
    window.knotBook.open(CH.findIndex(c => c.page));
  };
  new ResizeObserver(() => {
    if (book.open) paint();
  }).observe(cv);
  window.knotBook = {
    open: i => {
      if (!book.open) book.showModal();
      open(i);
    },
    get state() {
      return { ch, S: S[ch], R, T };
    },
    redraw,
    CH,
    MAP,
  };
}
