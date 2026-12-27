/* Patterns for the hand: a grid where one square is one stitch, for cross-stitch, knitting, crochet and weaving.
   Pieces (motifs, words, pictures, dots drawn by hand) lie on it; compose() turns them into a colour for every square,
   and from that come the rows in words, the size, the amounts, the advice, a loom draft and a file for the printer. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    M = node ? require('./motifs.js') : root.Motifs,
    CO = node ? require('./colour.js') : root.Colour,
    { PI, min, max, abs, floor, ceil, round, hypot, sin, cos } = Math,
    mod = (a, n) => ((a % n) + n) % n,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const MOST = 160,
    FEW = 2,
    COLS = 8,
    HEX = /^#[0-9a-f]{6}$/i,
    num = (v, a, b, d) => (v != null && v !== '' && typeof v != 'boolean' && Number.isFinite(+v) ? clamp(+v, a, b) : d),
    whole = (v, a, b, d) => round(num(v, a, b, d));
  const CRAFTS = {
      // tension: stitches and rows in ten centimetres
      cross: {
        name: 'Cross-stitch',
        what: 'One cross for each square, on cloth with a grid',
        stitch: ['stitch', 'stitches'],
        row: 'Row',
      },
      knit: {
        name: 'Knitting',
        what: 'Plain knitting in two or more colours',
        stitch: ['stitch', 'stitches'],
        row: 'Row',
        g: [24, 28],
      },
      crochet: {
        name: 'Crochet',
        what: 'Single crochet in two or more colours',
        stitch: ['stitch', 'stitches'],
        row: 'Row',
        g: [18, 20],
      },
      weave: {
        name: 'Weaving',
        what: 'Two colours, one for the warp and one for the weft',
        stitch: ['thread', 'threads'],
        row: 'Pick',
        g: [60, 60],
      },
    },
    COUNTS = [11, 14, 16, 18],
    STRANDS = { 11: 3, 14: 2, 16: 2, 18: 2 },
    SKEIN = { 11: 900, 14: 1500, 16: 1700, 18: 2000 }; // full crosses from a skein of eight metres, with something left over for beginnings and mistakes

  /* ---------- a chart from a file, or from nothing ---------- */
  function piece(o, n, i) {
    if (!o || typeof o != 'object') return null;
    const at = {
        id: whole(o.id, 1, 1e9, i + 1),
        x: whole(o.x, -400, 400, 0),
        y: whole(o.y, -400, 400, 0),
        ...(o.flip ? { flip: true } : {}),
        ...(o.turn ? { turn: mod(whole(o.turn, -9, 9, 0), 4) } : {}),
      },
      rep = /^(row|all)$/.test(o.rep) ? { rep: o.rep } : {},
      k = whole(o.k, 1, 8, 1),
      gap = o.gap == null ? {} : { gap: whole(o.gap, 0, 40, 3) };
    if (o.t == 'mot')
      return M.valid(o.mot) ? { t: 'mot', mot: o.mot, c: whole(o.c, 0, n - 1, 1), k, ...at, ...rep, ...gap } : null;
    if (o.t != 'pix') return null;
    const w = whole(o.w, 1, MOST, 0),
      h = whole(o.h, 1, MOST, 0);
    if (!w || !h || typeof o.px != 'string' || o.px.length != w * h) return null;
    return {
      t: 'pix',
      w,
      h,
      px: [...o.px].map(c => (c >= '0' && c < String(n) ? c : '.')).join(''),
      k,
      ...(o.ink ? { ink: true } : {}),
      ...at,
      ...rep,
      ...gap,
    };
  }
  function clean(d) {
    d = d && typeof d == 'object' ? d : {};
    const craft = Object.prototype.hasOwnProperty.call(CRAFTS, d.craft) ? d.craft : 'cross',
      cols = (Array.isArray(d.cols) ? d.cols : [])
        .filter(c => HEX.test(c))
        .map(c => c.toLowerCase())
        .slice(0, COLS);
    for (const c of ['#fbf6e9', '#b3202c']) if (cols.length < 2) cols.push(c);
    const g = {};
    for (const k of ['knit', 'crochet', 'weave']) {
      const q = d.g && Array.isArray(d.g[k]) ? d.g[k] : [],
        z = CRAFTS[k].g;
      g[k] = [num(q[0], 4, 240, z[0]), num(q[1], 4, 240, z[1])];
    }
    return {
      craft,
      w: whole(d.w, FEW, MOST, 48),
      h: whole(d.h, FEW, MOST, 48),
      cols,
      it: (Array.isArray(d.it) ? d.it : [])
        .slice(0, 200)
        .map((o, i) => piece(o, cols.length, i))
        .filter(Boolean),
      count: COUNTS.includes(+d.count) ? +d.count : 14,
      g,
      round: !!d.round,
      hold: d.hold == null ? true : !!d.hold,
      row: whole(d.row, 0, MOST, 0),
    };
  }

  /* ---------- from pieces to squares ---------- */
  const sizeOf = o => {
    const m = o.t == 'mot' ? M.read(o.mot) : o,
      w = m.w * (o.k || 1),
      h = m.h * (o.k || 1);
    return (o.turn || 0) % 2 ? [h, w] : [w, h];
  };
  function dot(o) {
    // the colour of a piece at one of its own squares, or -1
    const m = o.t == 'mot' ? M.read(o.mot) : o,
      k = o.k || 1,
      t = o.turn || 0;
    return (u, v) => {
      u = floor(u / k);
      v = floor(v / k);
      let x = t == 0 ? u : t == 1 ? v : t == 2 ? m.w - 1 - u : m.w - 1 - v,
        y = t == 0 ? v : t == 1 ? m.h - 1 - u : t == 2 ? m.h - 1 - v : u;
      if (o.flip) x = m.w - 1 - x;
      if (o.t == 'mot') return m.at(x, y) ? o.c : -1;
      const c = m.px[y * m.w + x];
      return c == '.' || c == null ? -1 : +c;
    };
  }
  const home = D => [D.w >> 1, D.h >> 1],
    boxOf = (D, o) => {
      const [cx, cy] = home(D),
        [w, h] = sizeOf(o);
      return [cx + o.x, cy + o.y, w, h];
    };
  function places(D, o) {
    // where its copies lie: once, side by side, or over everything, every second row half a step further on
    const [x, y, w, h] = boxOf(D, o);
    if (!o.rep) return [[x, y]];
    const net = o.t == 'mot' && M.read(o.mot).net,
      g = net ? 0 : o.gap == null ? (o.t == 'mot' ? M.read(o.mot).gap : 3) * (o.k || 1) : o.gap,
      P = w + g,
      Q = h + max(0, g - 1),
      L = [];
    const i0 = floor(-(x + w + P) / P),
      i1 = ceil((D.w - x + P) / P);
    if (o.rep == 'row') {
      for (let i = i0; i <= i1; i++) L.push([x + i * P, y]);
      return L;
    }
    for (let j = floor(-(y + h) / Q); j <= ceil((D.h - y) / Q); j++)
      for (let i = i0; i <= i1; i++) L.push([x + i * P + (!net && mod(j, 2) ? P >> 1 : 0), y + j * Q]);
    return L;
  }
  function compose(D) {
    const { w, h } = D,
      G = new Uint8Array(w * h);
    for (const o of D.it) {
      const [ow, oh] = sizeOf(o),
        at = dot(o);
      for (const [x, y] of places(D, o)) {
        if (x >= w || y >= h || x + ow <= 0 || y + oh <= 0) continue;
        for (let v = max(0, -y); v < oh && y + v < h; v++)
          for (let u = max(0, -x); u < ow && x + u < w; u++) {
            const c = at(u, v);
            if (c >= 0) G[(y + v) * w + x + u] = c;
          }
      }
    }
    return D.craft == 'weave'
      ? cloth(
          D,
          G.map(c => (c ? 1 : 0)),
        )
      : G;
  }
  function cloth(D, G) {
    // a cloth has two colours; where a thread would lie loose over more than five others it is held at every fifth crossing, as in a satin
    if (!D.hold) return G;
    const { w, h } = D,
      L = new Uint16Array(w * h),
      run = (n, m, at) => {
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m;) {
            let e = j + 1;
            while (e < m && G[at(i, e)] == G[at(i, j)]) e++;
            for (let k = j; k < e; k++) L[at(i, k)] = max(L[at(i, k)], e - j);
            j = e;
          }
      };
    run(h, w, (y, x) => y * w + x);
    run(w, h, (x, y) => y * w + x);
    return G.map((c, i) => {
      if (L[i] <= 5) return c;
      const s = mod((i % w) + 2 * ((i / w) | 0), 5);
      return c ? (s ? 1 : 0) : s == 2 ? 1 : 0;
    });
  }
  function hit(D, x, y) {
    for (let i = D.it.length - 1; i >= 0; i--) {
      const o = D.it[i],
        [w, h] = sizeOf(o),
        at = dot(o);
      if (
        places(D, o).some(
          ([a, b]) => x >= a && y >= b && x < a + w && y < b + h && ((o.t == 'mot' && !o.rep) || at(x - a, y - b) >= 0),
        )
      )
        return o;
    }
    return null;
  }

  /* ---------- size, amounts and rows ---------- */
  const tension = D => D.g[D.craft],
    aspect = D => (D.craft == 'cross' ? 1 : tension(D)[1] / tension(D)[0]),
    size = D =>
      D.craft == 'cross'
        ? [(D.w / D.count) * 2.54, (D.h / D.count) * 2.54]
        : [(D.w / tension(D)[0]) * 10, (D.h / tension(D)[1]) * 10];
  const KEY = 'ABCDEFGH',
    cm = v => (v < 10 ? v.toFixed(1) : String(round(v)));
  function rows(D, G = compose(D)) {
    // in the order of working: knitting and crochet begin at the bottom right
    const up = D.craft != 'cross',
      turns = /knit|crochet/.test(D.craft);
    return Array.from({ length: D.h }, (_, i) => {
      const y = up ? D.h - 1 - i : i,
        left = !turns || (!D.round && i % 2 == 1),
        runs = [];
      for (let j = 0; j < D.w; j++) {
        const c = G[y * D.w + (left ? j : D.w - 1 - j)],
          l = runs[runs.length - 1];
        l && l[0] == c ? l[1]++ : runs.push([c, 1]);
      }
      return { n: i + 1, y, left, runs };
    });
  }
  function rhythm(L) {
    // [where, how many together, how often], so that the same few runs over and over are said once
    const o = [];
    for (let i = 0; i < L.length;) {
      let best = null;
      for (let p = 1; p <= 8 && i + 2 * p <= L.length; p++) {
        let q = 1;
        while (i + (q + 1) * p <= L.length && L.slice(i + q * p, i + (q + 1) * p).every((s, j) => s == L[i + j])) q++;
        const save = (q - 1) * p;
        if (q > 1 && save > 1 && (!best || save > best.save)) best = { p, q, save };
      }
      if (best) {
        o.push([i, best.p, best.q]);
        i += best.p * best.q;
      } else o.push([i++, 1, 1]);
    }
    return o;
  }
  const brief = L =>
      rhythm(L)
        .map(([i, p, q]) => (q > 1 ? `(${L.slice(i, i + p).join(', ')}) ${q} times` : L[i]))
        .join(', '),
    groups = R => {
      const o = [];
      for (const [i, p, q] of rhythm(R.map(String))) {
        const l = o[o.length - 1];
        q < 2 && l && l.times < 2 ? l.runs.push(...R.slice(i, i + p)) : o.push({ runs: R.slice(i, i + p), times: q });
      }
      return o;
    };
  const lifts = r => {
      const o = [];
      let x = 1;
      for (const [c, n] of r.runs) {
        if (c) o.push(n > 1 ? `${x}–${x + n - 1}` : String(x));
        x += n;
      }
      return o;
    },
    way = (D, r) =>
      D.craft == 'weave'
        ? ''
        : `${D.craft == 'knit' && !D.round ? (r.left ? 'wrong side, ' : 'right side, ') : ''}${r.left ? 'left to right' : 'right to left'}`;
  const words = (D, r) =>
      D.craft == 'weave'
        ? lifts(r).length
          ? 'lift ' + brief(lifts(r))
          : 'lift nothing'
        : brief(r.runs.map(([c, n]) => (D.craft == 'cross' && !c ? `skip ${n}` : `${n} ${KEY[c]}`))),
    title = (D, r) => `${D.round && /knit|crochet/.test(D.craft) ? 'Round' : CRAFTS[D.craft].row} ${r.n}`,
    say = (D, r) => {
      const w = way(D, r);
      return `${title(D, r)}${w ? ` (${w})` : ''}: ${words(D, r)}`;
    };
  function listed(D, R = rows(D)) {
    // rows that are worked alike, one after the other, stand together: [title, the first of them]
    const o = [];
    for (const r of R) {
      const t = words(D, r),
        l = o[o.length - 1];
      if (l && l.t == t && r.n > 2) l.b = r.n;
      else o.push({ t, r, b: r.n });
    }
    return o.map(({ r, b }) => [b > r.n ? `${title(D, r).replace(/ \d+$/, 's')} ${r.n}–${b}` : title(D, r), r]);
  }
  function used(D, G = compose(D)) {
    const n = Array(COLS).fill(0),
      N = names(D.cols);
    for (const c of G) n[c]++;
    return n
      .map((n, c) => ({
        c,
        n,
        key: KEY[c],
        hex: D.cols[c],
        name: N[c],
        skeins: D.craft == 'cross' && c && n ? ceil(n / SKEIN[D.count]) : 0,
      }))
      .filter(u => u.n);
  }
  function carried(D, G) {
    // knitting: how far a yarn runs behind the others, row by row -> [longest, its row, how many rows go past five]
    let far = 0,
      at = 0,
      many = 0;
    for (const r of rows(D, G)) {
      const L = r.runs,
        seen = new Map();
      let x = 0,
        m = 0;
      for (const [c, n] of L) {
        if (seen.has(c)) m = max(m, x - seen.get(c));
        x += n;
        seen.set(c, x);
      }
      if (D.round && L.length > 1) {
        const first = new Map();
        x = 0;
        for (const [c, n] of L) {
          if (!first.has(c)) first.set(c, x);
          x += n;
        }
        for (const [c, e] of seen) m = max(m, D.w - e + first.get(c));
      }
      if (m > 5) many++;
      if (m > far) {
        far = m;
        at = r.n;
      }
    }
    return [far, at, many];
  }
  function floats(D, G) {
    // the longest way a thread or yarn goes without being caught
    if (D.craft != 'weave') return carried(D, G)[0];
    let far = 0;
    const run = (n, m, at) => {
      for (let i = 0; i < n; i++) {
        let l = 0,
          was = -1;
        for (let j = 0; j < m; j++) {
          const c = at(i, j);
          l = c === was ? l + 1 : 1;
          was = c;
          if (l > far) far = l;
        }
      }
    };
    run(D.h, D.w, (y, x) => G[y * D.w + x]);
    run(D.w, D.h, (x, y) => G[y * D.w + x]);
    return far;
  }
  function loom(D, G = compose(D)) {
    // threads that always rise together share a shaft, picks that lift the same threads share a treadle
    const S = new Map(),
      T = new Map(),
      threading = [],
      treadling = [],
      on = (x, y) => G[y * D.w + x] > 0;
    for (let x = 0; x < D.w; x++) {
      let k = '';
      for (let y = 0; y < D.h; y++) k += on(x, y) ? 1 : 0;
      if (!S.has(k)) S.set(k, S.size);
      threading.push(S.get(k));
    }
    for (let y = 0; y < D.h; y++) {
      let k = '';
      for (let x = 0; x < D.w; x++) k += on(x, y) ? 1 : 0;
      if (!T.has(k)) T.set(k, T.size);
      treadling.push(T.get(k));
    }
    const tie = Array.from({ length: S.size }, () => Array(T.size).fill(false));
    for (let x = 0; x < D.w; x++) for (let y = 0; y < D.h; y++) if (on(x, y)) tie[threading[x]][treadling[y]] = true;
    return { shafts: S.size, treadles: T.size, threading, treadling, tie };
  }
  function notes(D, G = compose(D)) {
    // what somebody who makes this ought to know first
    const o = [],
      [w, h] = size(D),
      U = used(D, G),
      row = D.round ? 'round' : 'row',
      list = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]);
    if (D.craft == 'cross') {
      o.push(
        `Cut the cloth at least ${ceil(w + 15)} by ${ceil(h + 15)} cm. That leaves 7 to 8 cm all round.`,
        `Use ${STRANDS[D.count]} strands of the six in a skein, and begin in the middle, where the arrows meet.`,
      );
    } else if (D.craft == 'knit') {
      o.push(
        D.round
          ? `Cast on ${D.w} stitches, or any multiple of ${D.w}, and join. Knit every round, right to left on the chart.`
          : `Cast on ${D.w} stitches. Row 1 is the lowest. Odd rows are knitted and read from right to left, even rows are purled and read from left to right.`,
      );
      const [far, at, many] = carried(D, G),
        three = rows(D, G)
          .filter(r => new Set(r.runs.map(q => q[0])).size > 2)
          .map(r => r.n);
      if (far > 5)
        o.push(
          `A yarn runs behind ${far} stitches in ${row} ${at}${many > 1 ? `, and behind more than 5 in ${many} ${row}s` : ''}. Catch it every 3 to 5 stitches.`,
        );
      if (three.length)
        o.push(
          `There are three colours or more in ${three.length} ${row}${three.length > 1 ? 's' : ''}${three.length < 7 ? ` (${list(three)})` : ''}. It is easier to knit two of them and to add the third afterwards with duplicate stitch.`,
        );
    } else if (D.craft == 'crochet')
      o.push(
        D.round
          ? `Chain ${D.w}, or any multiple of ${D.w}, and join. Every round is read from right to left.`
          : `Chain ${D.w + 1}. Begin row 1 in the second chain from the hook. Odd rows are read from right to left, even rows from left to right.`,
        'One square is one single crochet (US), which is a double crochet in UK patterns. Lay the resting yarn along the top and work over it. Change colour in the last pull through of the stitch before.',
      );
    else {
      const L = loom(D, G),
        far = floats(D, G);
      o.push(
        `Warp ${D.w} threads of ${U.find(u => u.c == 1) ? 'B' : 'A'}, weave with A. In each pick lift the threads named in the row, counted from the left.`,
        L.shafts <= 8 && L.treadles <= 10
          ? `A loom with ${L.shafts} shafts and ${L.treadles} treadles weaves it. The draft is in the PDF.`
          : `It needs ${L.shafts} different shafts, more than most looms have. Lift the threads by hand with a pick-up stick, row by row.`,
      );
      if (far > 7)
        o.push(
          D.hold
            ? `The longest float passes ${far} threads.`
            : `A thread lies loose over ${far} others. Switch on “Hold every thread”, or the cloth will not hold together.`,
        );
    }
    if (U.length < 2) o.unshift('There is only the ground so far. Put a motif, words or a picture on it.');
    return o;
  }

  /* ---------- names for colours, so that rows can be told and yarn can be asked for ---------- */
  function nameOf(c) {
    const [L, C, H] = CO.lch(c),
      d = mod((H * 180) / PI, 360);
    if (C < 0.04 && !(C > 0.018 && L > 0.8))
      return L > 0.955 ? 'white' : L > 0.78 ? 'light grey' : L > 0.5 ? 'grey' : L > 0.28 ? 'dark grey' : 'black';
    if (L > 0.88 && C < 0.06 && d > 40 && d < 120) return 'cream';
    const hue =
      d < 8 || d >= 345
        ? 'pink'
        : d < 38
          ? 'red'
          : d < 68
            ? 'orange'
            : d < 98
              ? 'yellow'
              : d < 168
                ? 'green'
                : d < 212
                  ? 'teal'
                  : d < 282
                    ? 'blue'
                    : d < 328
                      ? 'purple'
                      : 'pink';
    if (hue == 'red' && L > 0.68) return 'pink';
    if (hue == 'orange' && (L < 0.56 || C < 0.09)) return L < 0.4 ? 'dark brown' : L > 0.72 ? 'beige' : 'brown';
    if (hue == 'yellow' && L < 0.84) return L < 0.55 ? 'olive' : 'gold';
    return (L < 0.45 ? 'dark ' : L > 0.8 && hue != 'yellow' ? 'light ' : '') + hue;
  }
  function names(L) {
    const N = L.map(nameOf),
      seen = new Map();
    return N.map((n, i) => {
      const k = seen.get(n) || 0;
      seen.set(n, k + 1);
      return k ? `${n} ${k + 1}` : n;
    });
  }

  /* ---------- a picture in few colours, one for every square ---------- */
  function reduce(px, W, H, w, h, n, pal) {
    // pal: colours to keep to, the ground first
    let P = pal ? pal.map(c => ({ c, p: CO.lab(c) })) : CO.groups(px, n + 2);
    if (!P.length) return null;
    const memo = new Int8Array(32768).fill(-1),
      near = i => {
        const k = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
        if (memo[k] >= 0) return memo[k];
        const q = CO.fromRgb(px[i], px[i + 1], px[i + 2]);
        let b = 0,
          d = 1e9;
        P.forEach((z, j) => {
          const e = (q[0] - z.p[0]) ** 2 + (q[1] - z.p[1]) ** 2 + (q[2] - z.p[2]) ** 2;
          if (e < d) {
            d = e;
            b = j;
          }
        });
        return (memo[k] = b);
      };
    const vote = () => {
      const G = new Int8Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const v = new Float32Array(P.length + 1),
            x0 = floor((x * W) / w),
            x1 = max(x0 + 1, floor(((x + 1) * W) / w)),
            y0 = floor((y * H) / h),
            y1 = max(y0 + 1, floor(((y + 1) * H) / h));
          for (let j = y0; j < y1 && j < H; j++)
            for (let i = x0; i < x1 && i < W; i++) {
              const q = 4 * (j * W + i);
              v[px[q + 3] < 128 ? P.length : near(q)]++;
            }
          let b = 0;
          for (let i = 1; i <= P.length; i++) if (v[i] > v[b]) b = i;
          G[y * w + x] = b;
        }
      return G;
    };
    let G = vote();
    if (!pal) {
      const n0 = Array(P.length + 1).fill(0),
        rim = Array(P.length + 1).fill(0);
      G.forEach((c, i) => {
        n0[c]++;
        const x = i % w,
          y = (i / w) | 0;
        if (!x || !y || x == w - 1 || y == h - 1) rim[c]++;
      });
      let g = 0;
      for (let i = 1; i < P.length; i++) if (rim[i] > rim[g]) g = i;
      const keep = [
        g,
        ...P.map((_, i) => i)
          .filter(i => i != g && n0[i] > 0.003 * w * h)
          .sort((a, b) => n0[b] - n0[a]),
      ].slice(0, n);
      P = keep.map(i => P[i]);
      memo.fill(-1);
      G = vote();
    }
    return { cols: P.map(q => q.c), px: Array.from(G, c => (c == P.length ? '.' : String(c))).join('') };
  }

  /* ---------- signs ---------- */
  const ring = (r, n = 14) =>
      Array.from({ length: n }, (_, i) => [r * cos((i * 2 * PI) / n), r * sin((i * 2 * PI) / n)]),
    bar = (l, t, a) =>
      [
        [-l, -t],
        [l, -t],
        [l, t],
        [-l, t],
      ].map(([x, y]) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)]);
  const SIGNS = [
      [],
      [ring(0.21)],
      [bar(0.3, 0.055, PI / 4), bar(0.3, 0.055, -PI / 4)],
      [
        [
          [0, -0.27],
          [0.28, 0.22],
          [-0.28, 0.22],
        ],
      ],
      [bar(0.2, 0.2, 0)],
      [bar(0.29, 0.06, 0), bar(0.29, 0.06, PI / 2)],
      [
        [
          [0, -0.3],
          [0.24, 0],
          [0, 0.3],
          [-0.24, 0],
        ],
      ],
      [bar(0.32, 0.06, -PI / 3)],
    ],
    onto = c => (CO.lum(c) > 0.3 ? '#161616' : '#ffffff'); // one for each colour, for whoever prints in black and white

  /* ---------- on a canvas ----------
   One stitch of every colour is drawn once and then stamped, so that a large piece can be moved about without waiting. */
  function draw(c, D, G, o) {
    // o: x, y of the corner, cw and ch of a square, all in the units of the canvas; px: how many real pixels a unit has; look: how the finished piece looks; sign; clip: the squares that can be seen
    const { w, h } = D,
      { x: X, y: Y, cw, ch } = o,
      col = D.cols,
      px = o.px || 1,
      [x0, x1, y0, y1] = o.clip
        ? [max(0, o.clip[0]), min(w, o.clip[1]), max(0, o.clip[2]), min(h, o.clip[3])]
        : [0, w, 0, h],
      look = o.look && min(cw, ch) * px > 3,
      over = px < 3 ? 0.3 / px : 0;
    if (x1 <= x0 || y1 <= y0) return;
    const flat = f => {
        const by = new Map();
        for (let j = y0; j < y1; j++)
          for (let i = x0; i < x1;) {
            const v = G[j * w + i];
            let n = 1;
            while (i + n < x1 && G[j * w + i + n] == v) n++;
            (by.get(v) || by.set(v, []).get(v)).push(i, j, n);
            i += n;
          }
        for (const [v, L] of by) {
          c.fillStyle = f(v);
          for (let k = 0; k < L.length; k += 3)
            c.fillRect(X + L[k] * cw, Y + L[k + 1] * ch, L[k + 2] * cw + over, ch + over);
        }
      },
      spots = Array.from({ length: col.length }, () => []);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) spots[G[j * w + i]].push(i, j);
    const m = 0.3,
      stamp = (v, f) => {
        const L = spots[v];
        if (!L.length) return;
        const W = max(2, ceil((1 + 2 * m) * cw * px)),
          H = max(2, ceil((1 + 2 * m) * ch * px)),
          q = document.createElement('canvas'),
          x = q.getContext('2d'),
          a = (1 + 2 * m) * cw,
          b = (1 + 2 * m) * ch;
        q.width = W;
        q.height = H;
        x.scale(W / a, H / b);
        x.translate(m * cw, m * ch);
        f(x);
        for (let k = 0; k < L.length; k += 2) c.drawImage(q, X + (L[k] - m) * cw, Y + (L[k + 1] - m) * ch, a, b);
      };
    if (look) looks(c, D, { X, Y, cw, ch, x0, x1, y0, y1, flat, stamp });
    else flat(v => col[v]);
    if (o.look) return;
    if (min(cw, ch) * px > 3.4) {
      const line = (k, a, wide) => {
        c.strokeStyle = a;
        c.lineWidth = wide / px;
        c.beginPath();
        for (let i = ceil(x0 / k) * k; i <= x1; i += k) {
          c.moveTo(X + i * cw, Y + y0 * ch);
          c.lineTo(X + i * cw, Y + y1 * ch);
        }
        for (let j = 0; j <= h; j += k) {
          const y = D.craft == 'cross' ? j : h - j;
          if (y < y0 || y > y1) continue;
          c.moveTo(X + x0 * cw, Y + y * ch);
          c.lineTo(X + x1 * cw, Y + y * ch);
        }
        c.stroke();
      };
      line(1, 'rgba(20,30,34,.32)', 0.8);
      line(10, 'rgba(20,30,34,.8)', 1.5);
    }
    c.strokeStyle = 'rgba(20,30,34,.8)';
    c.lineWidth = 1.5 / px;
    c.strokeRect(X, Y, w * cw, h * ch);
    if (o.sign && min(cw, ch) * px > 8) {
      const s = min(cw, ch);
      col.forEach(
        (k, v) =>
          SIGNS[v].length &&
          stamp(v, x => {
            x.fillStyle = onto(k);
            x.beginPath();
            for (const P of SIGNS[v]) {
              P.forEach((p, n) =>
                n ? x.lineTo(cw / 2 + p[0] * s, ch / 2 + p[1] * s) : x.moveTo(cw / 2 + p[0] * s, ch / 2 + p[1] * s),
              );
              x.closePath();
            }
            x.fill();
          }),
      );
    }
  }
  function looks(c, D, { X, Y, cw, ch, x0, x1, y0, y1, flat, stamp }) {
    // stitches as they lie in the finished piece
    const shade = (v, k) => {
        const [L, C, H] = CO.lch(v);
        return CO.hex(clamp(L + k, 0, 1), C, H);
      },
      col = D.cols;
    if (D.craft == 'cross') {
      c.fillStyle = col[0];
      c.fillRect(X + x0 * cw, Y + y0 * ch, (x1 - x0) * cw, (y1 - y0) * ch);
      c.fillStyle = shade(col[0], CO.lum(col[0]) > 0.2 ? -0.13 : 0.13);
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) c.fillRect(X + (i - 0.09) * cw, Y + (j - 0.09) * ch, 0.18 * cw, 0.18 * ch);
      col.forEach(
        (q, v) =>
          v &&
          stamp(v, x => {
            x.lineCap = 'round';
            for (const back of [true, false])
              for (const [k, t] of [
                [-0.1, 0.34],
                [0, 0.24],
              ]) {
                x.strokeStyle = shade(q, k + (back ? -0.04 : 0));
                x.lineWidth = t * cw;
                x.beginPath();
                if (back) {
                  x.moveTo(0.16 * cw, 0.16 * ch);
                  x.lineTo(0.84 * cw, 0.84 * ch);
                } else {
                  x.moveTo(0.84 * cw, 0.16 * ch);
                  x.lineTo(0.16 * cw, 0.84 * ch);
                }
                x.stroke();
              }
          }),
      );
      return;
    }
    if (D.craft == 'weave') {
      flat(() => shade(col[0], -0.25));
      [0, 1].forEach(v =>
        stamp(v, x => {
          x.fillStyle = col[v];
          v
            ? x.fillRect(0.1 * cw, -0.04 * ch, 0.8 * cw, 1.08 * ch)
            : x.fillRect(-0.04 * cw, 0.1 * ch, 1.08 * cw, 0.8 * ch);
          x.fillStyle = shade(col[v], -0.09);
          v ? x.fillRect(0.68 * cw, 0, 0.22 * cw, ch) : x.fillRect(0, 0.68 * ch, cw, 0.22 * ch);
        }),
      );
      return;
    }
    flat(v => shade(col[v], -0.13));
    col.forEach((q, v) =>
      stamp(v, x => {
        if (D.craft == 'knit') {
          for (const [s, k] of [
            [-1, 0],
            [1, -0.045],
          ]) {
            const m = cw / 2;
            x.fillStyle = shade(q, k);
            x.beginPath();
            x.moveTo(m, 1.12 * ch);
            x.quadraticCurveTo(m + s * 0.02 * cw, 0.72 * ch, m + s * 0.46 * cw, 0.02 * ch);
            x.quadraticCurveTo(m + s * 0.56 * cw, -0.1 * ch, m + s * 0.36 * cw, 0.02 * ch);
            x.quadraticCurveTo(m + s * 0.02 * cw, 0.3 * ch, m, 0.66 * ch);
            x.closePath();
            x.fill();
          }
          return;
        }
        for (const [k, r] of [
          [-0.08, 0.5],
          [0, 0.4],
        ]) {
          x.fillStyle = shade(q, k);
          x.beginPath();
          x.ellipse(cw / 2, ch / 2, r * cw, r * 0.92 * ch, 0, 0, 2 * PI);
          x.fill();
        }
        x.strokeStyle = shade(q, -0.2);
        x.lineWidth = 0.07 * cw;
        x.beginPath();
        x.moveTo(0.3 * cw, 0.34 * ch);
        x.lineTo(0.5 * cw, 0.62 * ch);
        x.lineTo(0.7 * cw, 0.34 * ch);
        x.stroke();
      }),
    );
  }

  /* ---------- a file for the printer: PDF with nothing but lines, areas and the letters every reader has ---------- */
  const WIDE = [
    278,
    278,
    355,
    556,
    556,
    889,
    667,
    191,
    333,
    333,
    389,
    584,
    278,
    333,
    278,
    278,
    ...Array(10).fill(556),
    278,
    278,
    584,
    584,
    584,
    556,
    1015,
    667,
    667,
    722,
    722,
    667,
    611,
    778,
    722,
    278,
    500,
    667,
    556,
    833,
    722,
    778,
    667,
    778,
    722,
    667,
    611,
    722,
    667,
    944,
    667,
    667,
    611,
    278,
    278,
    278,
    469,
    556,
    333,
    556,
    556,
    500,
    556,
    556,
    278,
    556,
    556,
    222,
    222,
    500,
    222,
    833,
    556,
    556,
    556,
    556,
    333,
    500,
    278,
    556,
    500,
    722,
    500,
    500,
    500,
    334,
    260,
    334,
    584,
  ];
  const long = (t, s) => ([...t].reduce((l, c) => l + (WIDE[c.charCodeAt(0) - 32] || 556), 0) * s) / 1000,
    WIN = { '–': '\x96', '“': '\x93', '”': '\x94', '’': '\x92', '×': '\xd7' },
    plain = t =>
      [...String(t)]
        .map(c => WIN[c] || (c.charCodeAt(0) < 256 ? c : '?'))
        .join('')
        .replace(/[\\()]/g, '\\$&'),
    wrap = (t, w, s) => {
      const o = [];
      let l = '';
      for (const q of t.split(' ')) {
        const n = l ? l + ' ' + q : q;
        if (l && long(n, s) > w) {
          o.push(l);
          l = q;
        } else l = n;
      }
      if (l) o.push(l);
      return o;
    };
  const A4 = [595.28, 841.89],
    n2 = v => String(+v.toFixed(2)),
    rgb = c => [1, 3, 5].map(i => +(parseInt(c.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  class Page {
    constructor(w = A4[0], h = A4[1]) {
      this.w = w;
      this.h = h;
      this.o = [];
      this.f = this.s = null;
      this.img = [];
    }
    fill(c) {
      if (this.f != c) {
        this.f = c;
        this.o.push(rgb(c) + ' rg');
      }
      return this;
    }
    pen(c, w) {
      const k = c + w;
      if (this.s != k) {
        this.s = k;
        this.o.push(`${rgb(c)} RG ${n2(w)} w`);
      }
      return this;
    }
    rect(x, y, w, h) {
      this.o.push(`${n2(x)} ${n2(this.h - y - h)} ${n2(w)} ${n2(h)} re f`);
    }
    box(x, y, w, h) {
      this.o.push(`${n2(x)} ${n2(this.h - y - h)} ${n2(w)} ${n2(h)} re S`);
    }
    line(a, b, c, d) {
      this.o.push(`${n2(a)} ${n2(this.h - b)} m ${n2(c)} ${n2(this.h - d)} l S`);
    }
    trace(P, c, w) {
      this.pen(c, w);
      this.o.push(P.map((p, i) => `${n2(p[0])} ${n2(this.h - p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' S');
    }
    clip(x, y, w, h) {
      this.o.push(`${n2(x)} ${n2(this.h - y - h)} ${n2(w)} ${n2(h)} re W n 1 j`);
      this.f = this.s = null;
    }
    disc(x, y, r) {
      const k = 0.5523 * r,
        Y = this.h - y;
      this.o.push(
        `${n2(x + r)} ${n2(Y)} m ${[
          [r, k, k, r, 0, r],
          [-k, r, -r, k, -r, 0],
          [-r, -k, -k, -r, 0, -r],
          [k, -r, r, -k, r, 0],
        ]
          .map(q => q.map((v, i) => n2(i % 2 ? Y + v : x + v)).join(' ') + ' c')
          .join(' ')} f`,
      );
    } // a line through points, a frame that nothing leaves, a filled circle
    poly(P) {
      this.o.push(P.map((p, i) => `${n2(p[0])} ${n2(this.h - p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' h f');
    }
    text(x, y, t, s = 10, bold) {
      this.o.push(`BT /F${bold ? 2 : 1} ${n2(s)} Tf ${n2(x)} ${n2(this.h - y)} Td (${plain(t)}) Tj ET`);
    }
    right(x, y, t, s, bold) {
      this.text(x - long(t, s), y, t, s, bold);
    }
    mid(x, y, t, s, bold) {
      this.text(x - long(t, s) / 2, y, t, s, bold);
    }
    picture(jpeg, iw, ih, x, y, w, h) {
      this.img.push({ jpeg, iw, ih });
      this.o.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(this.h - y - h)} cm /I${this.img.length} Do Q`);
    } // jpeg: the bytes of a JPEG picture
  }
  function bind(pages) {
    // pages -> the bytes of the file
    const parts = [],
      at = [];
    let z = 0;
    const put = v => {
        const b = typeof v == 'string' ? Uint8Array.from(v, c => c.charCodeAt(0) & 255) : v;
        parts.push(b);
        z += b.length;
      },
      obj = (body, stream) => {
        at.push(z);
        put(`${at.length} 0 obj\n`);
        if (stream) {
          put(`<< ${body}/Length ${stream.length} >>\nstream\n`);
          put(stream);
          put('\nendstream');
        } else put(body);
        put('\nendobj\n');
        return at.length;
      };
    put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    const first = 5;
    let next = first;
    const ids = pages.map(p => {
      const id = next;
      next += 2 + p.img.length;
      return id;
    });
    obj('<< /Type /Catalog /Pages 2 0 R >>');
    obj(`<< /Type /Pages /Count ${pages.length} /Kids [${ids.map(i => i + ' 0 R').join(' ')}] >>`);
    for (const f of ['Helvetica', 'Helvetica-Bold'])
      obj(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
    pages.forEach((p, i) => {
      const id = ids[i],
        X = p.img.map((_, k) => `/I${k + 1} ${id + 2 + k} 0 R`).join(' ');
      obj(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(p.w)} ${n2(p.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${X ? ` /XObject << ${X} >>` : ''} >> /Contents ${id + 1} 0 R >>`,
      );
      obj(
        '',
        Uint8Array.from(p.o.join('\n'), c => c.charCodeAt(0) & 255),
      );
      for (const g of p.img)
        obj(
          `/Type /XObject /Subtype /Image /Width ${g.iw} /Height ${g.ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `,
          g.jpeg,
        );
    });
    const x = z;
    put(
      `xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`,
    );
    const b = new Uint8Array(z);
    let k = 0;
    for (const p of parts) {
      b.set(p, k);
      k += p.length;
    }
    return b;
  }
  function grid(p, D, G, x0, y0, cw, ch, [a, b, c, d], sign = true) {
    // squares a…b across and c…d down, with their lines, signs and numbers
    const at = (i, j) => [x0 + (i - a) * cw, y0 + (j - c) * ch],
      W = (b - a) * cw,
      H = (d - c) * ch,
      turns = /knit|crochet/.test(D.craft),
      up = D.craft != 'cross';
    for (let j = c; j < d; j++)
      for (let i = a; i < b;) {
        const v = G[j * D.w + i];
        let n = 1;
        while (i + n < b && G[j * D.w + i + n] == v) n++;
        if (D.cols[v] != '#ffffff') {
          p.fill(D.cols[v]);
          p.rect(...at(i, j), n * cw, ch);
        }
        i += n;
      }
    const s = min(cw, ch);
    if (sign && s > 4.4)
      for (let v = 1; v < COLS; v++)
        for (let j = c; j < d; j++)
          for (let i = a; i < b; i++)
            if (G[j * D.w + i] == v) {
              p.fill(onto(D.cols[v]));
              const [x, y] = at(i + 0.5, j + 0.5);
              for (const P of SIGNS[v]) p.poly(P.map(q => [x + q[0] * s, y + q[1] * s]));
            }
    const heavy = (k, n, flip) => (flip ? n - k : k) % 10 == 0;
    for (const fat of [false, true]) {
      for (let i = a; i <= b; i++)
        if (heavy(i, D.w, turns) == fat) {
          p.pen(fat ? '#222222' : '#9a9a9a', fat ? 0.8 : 0.3);
          p.line(at(i, c)[0], y0, at(i, c)[0], y0 + H);
        }
      for (let j = c; j <= d; j++)
        if (heavy(j, D.h, up) == fat) {
          p.pen(fat ? '#222222' : '#9a9a9a', fat ? 0.8 : 0.3);
          p.line(x0, at(a, j)[1], x0 + W, at(a, j)[1]);
        }
    }
    p.pen('#111111', 1);
    p.box(x0, y0, W, H);
    p.fill('#222222');
    const f = clamp(ch * 0.72, 4.6, 7.5),
      all = ch > 6.4;
    for (let j = c; j < d; j++) {
      const n = up ? D.h - j : j + 1,
        y = at(a, j + 0.5)[1] + f * 0.36;
      if (!((all && turns) || n % 10 == 0 || n == 1)) continue;
      const l = !turns || (!D.round && n % 2 == 0);
      l ? p.right(x0 - 4, y, String(n), f) : p.text(x0 + W + 4, y, String(n), f);
    }
    for (let i = a; i < b; i++) {
      const n = turns ? D.w - i : i + 1;
      if (n % 10 == 0 || n == 1) p.mid(at(i + 0.5, c)[0], y0 - 4, String(n), 6);
    }
    if (D.craft == 'cross') {
      const mx = D.w / 2,
        my = D.h / 2;
      p.fill('#b3202c');
      if (mx >= a && mx <= b) {
        const x = at(mx, c)[0];
        p.poly([
          [x - 4, y0 - 18],
          [x + 4, y0 - 18],
          [x, y0 - 11],
        ]);
      }
      if (my >= c && my <= d) {
        const y = at(a, my)[1];
        p.poly([
          [x0 - 26, y - 4],
          [x0 - 26, y + 4],
          [x0 - 19, y],
        ]);
      }
    }
  }
  function pdf(D, more = {}) {
    // more.cover: { jpeg, w, h }, a picture of the finished piece
    const G = compose(D),
      U = used(D, G),
      R = rows(D, G),
      K = CRAFTS[D.craft],
      [w, h] = size(D),
      pages = [],
      m = 40,
      [PW, PH] = A4,
      sheet = () => {
        const p = new Page();
        pages.push(p);
        return p;
      },
      a = aspect(D);
    let p = sheet();
    p.fill('#111111');
    p.text(m, 62, `${K.name} pattern`, 22, true);
    p.text(
      m,
      82,
      `${D.w} by ${D.h} ${K.stitch[1]}, about ${cm(w)} by ${cm(h)} cm${D.craft == 'cross' ? ` on ${D.count}-count Aida` : ` at ${n2(tension(D)[0])} ${K.stitch[1]} and ${n2(tension(D)[1])} ${D.craft == 'weave' ? 'picks' : 'rows'} to 10 cm`}`,
      11,
    );
    const s0 = min(270 / (D.w * a), 330 / D.h);
    if (more.cover) {
      p.picture(more.cover.jpeg, more.cover.w, more.cover.h, m, 108, D.w * s0 * a, D.h * s0);
      p.pen('#555555', 0.6);
      p.box(m, 108, D.w * s0 * a, D.h * s0);
    } else grid(p, { ...D, craft: 'weave' }, G, m, 112, s0 * a, s0, [0, D.w, 0, D.h], false);
    let y = 118;
    const kx = m + 300;
    p.fill('#111111');
    p.text(kx, y, 'Colours', 13, true);
    y += 12;
    for (const u of U) {
      p.fill(u.hex);
      p.rect(kx, y, 18, 18);
      p.pen('#555555', 0.6);
      p.box(kx, y, 18, 18);
      p.fill(onto(u.hex));
      for (const P of SIGNS[u.c]) p.poly(P.map(q => [kx + 9 + q[0] * 18, y + 9 + q[1] * 18]));
      p.fill('#111111');
      p.text(kx + 26, y + 8, `${u.key}  ${u.name}`, 10.5, true);
      p.text(
        kx + 26,
        y + 18,
        D.craft == 'cross' && !u.c
          ? `${u.hex}  the bare cloth`
          : D.craft == 'weave'
            ? `${u.hex}  ${u.c ? 'warp, upright' : 'weft, level'}`
            : `${u.hex}  ${u.n.toLocaleString('en')} ${K.stitch[u.n > 1 ? 1 : 0]}${u.skeins ? `, ${u.skeins} skein${u.skeins > 1 ? 's' : ''}` : ''}`,
        8.5,
      );
      y += 28;
    }
    y = max(y + 10, 112 + D.h * s0 + 40);
    p.text(m, y, 'Before you begin', 13, true);
    y += 18;
    for (const t of notes(D, G)) {
      for (const l of wrap(t, PW - 2 * m - 12, 10.5)) {
        p.text(m, y, l, 10.5);
        y += 14;
      }
      y += 5;
    }
    const L = 34,
      T = 92,
      aw = PW - 2 * m - 2 * 22,
      ah = PH - T - 56,
      f = min(aw / (D.w * a), ah / D.h),
      one = f * min(a, 1) >= 7.4,
      ch0 = one ? min(f, 17) : 10.4 / min(1, a),
      share = (n, room) => ceil(n / ceil(n / max(1, floor(room)))),
      nx = one ? D.w : share(D.w, aw / (ch0 * a)),
      ny = one ? D.h : share(D.h, ah / ch0),
      ch = one ? ch0 : min(aw / nx / a, ah / ny, 15),
      cw = ch * a,
      turns = /knit|crochet/.test(D.craft),
      up = D.craft != 'cross';
    const cuts = (n, k, back) => {
      const o = [];
      if (back) for (let e = n; e > 0; e -= k) o.push([max(0, e - k), e]);
      else for (let s = 0; s < n; s += k) o.push([s, min(n, s + k)]);
      return o;
    };
    for (const [c, d] of cuts(D.h, ny, up))
      for (const [b0, b1] of cuts(D.w, nx, turns)) {
        p = sheet();
        p.fill('#111111');
        p.text(m, 52, 'Chart', 16, true);
        const s = turns ? [D.w - b1 + 1, D.w - b0] : [b0 + 1, b1],
          r = up ? [D.h - d + 1, D.h - c] : [c + 1, d];
        p.text(
          m + 52,
          52,
          one
            ? 'the whole pattern'
            : `${K.stitch[1]} ${s[0]} to ${s[1]} of ${D.w}, ${D.craft == 'weave' ? 'picks' : 'rows'} ${r[0]} to ${r[1]} of ${D.h}`,
          10,
        );
        grid(p, D, G, m + 22 + (aw - (b1 - b0) * cw) / 2, T, cw, ch, [b0, b1, c, d]);
      }
    if (D.craft == 'weave') {
      const Q = loom(D, G);
      if (Q.shafts <= 16 && Q.treadles <= 24) {
        p = sheet();
        p.fill('#111111');
        p.text(m, 52, 'Loom draft', 16, true);
        p.text(
          m + 92,
          52,
          `${Q.shafts} shafts, ${Q.treadles} treadles. Threading on top, treadling at the side, tie-up in the corner.`,
          10,
        );
        const e = min((PW - 2 * m) / (D.w + Q.treadles + 2), (PH - 130) / (D.h + Q.shafts + 2), 14),
          X = m,
          Y = 76,
          x1 = X + (D.w + 1) * e,
          y1 = Y + (Q.shafts + 1) * e,
          net = (x, y, nx, ny, on) => {
            p.fill('#111111');
            for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (on(i, j)) p.rect(x + i * e, y + j * e, e, e);
            p.pen('#8a8a8a', 0.3);
            for (let i = 0; i <= nx; i++) p.line(x + i * e, y, x + i * e, y + ny * e);
            for (let j = 0; j <= ny; j++) p.line(x, y + j * e, x + nx * e, y + j * e);
          };
        net(X, Y, D.w, Q.shafts, (i, j) => Q.threading[i] == Q.shafts - 1 - j);
        net(x1, Y, Q.treadles, Q.shafts, (i, j) => Q.tie[Q.shafts - 1 - j][i]);
        net(x1, y1, Q.treadles, D.h, (i, j) => Q.treadling[j] == i);
        net(X, y1, D.w, D.h, (i, j) => G[j * D.w + i] > 0);
      }
    }
    p = null;
    let ty = 0;
    const line = (t, s, bold) => {
      if (!p || ty > PH - 56) {
        p = sheet();
        p.fill('#111111');
        p.text(
          m,
          52,
          R[0] && D.round ? 'Every round in words' : D.craft == 'weave' ? 'Every pick in words' : 'Every row in words',
          16,
          true,
        );
        ty = 78;
        p.text(m, ty - 6, U.map(u => `${u.key} = ${u.name}`).join('     '), 9);
        ty += 14;
      }
      p.text(m, ty, t, s, bold);
    };
    for (const [t, r] of listed(D, R)) {
      const body = wrap(
        `${way(D, r) && r.n < 3 && !t.includes('–') ? `(${way(D, r)}) ` : ''}${words(D, r)}`,
        PW - 2 * m - 82,
        9.2,
      );
      body.forEach((l, i) => {
        line(i ? '' : t, 9.2, true);
        p.text(m + 82, ty, l, 9.2);
        ty += 12.4;
      });
      ty += 2;
    }
    pages.forEach((q, i) => {
      q.fill('#666666');
      q.text(m, PH - 28, 'Made with Kaleidozoo', 8);
      q.right(PW - m, PH - 28, `Page ${i + 1} of ${pages.length}`, 8);
    });
    return bind(pages);
  }
  const O = {
    MOST,
    FEW,
    COLS,
    COUNTS,
    CRAFTS,
    SIGNS,
    KEY,
    clean,
    piece,
    compose,
    places,
    hit,
    boxOf,
    sizeOf,
    dot,
    home,
    rows,
    groups,
    say,
    words,
    title,
    way,
    listed,
    size,
    aspect,
    tension,
    used,
    notes,
    floats,
    loom,
    nameOf,
    names,
    reduce,
    draw,
    onto,
    cm,
    pdf,
    Page,
    bind,
    A4,
    wrap,
    long,
  };
  if (node) module.exports = O;
  else root.Chart = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
