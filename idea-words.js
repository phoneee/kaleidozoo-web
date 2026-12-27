/* Words that change into words. Every place on the page belongs to the letter it is nearest to, so letters grow until they meet and fit like tiles.
   From row to row the letters of one word turn slowly into the letters of the next.
   Source: M. C. Escher's Metamorphosis prints begin and end with a word; the kinds of change ("growth", "interpolation") are from
   C. S. Kaplan, Metamorphosis in Escher's art, Bridges 2008; the change between two outlines is an average of their distance fields. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    G = node ? require('../region.js') : root.Region,
    LT = node ? require('../fonts.js') : root.Letters;
  const { min, max, abs, floor, ceil, round, hypot, exp, log, atan2, PI } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    TAU = 2 * PI;

  /* ---------- letters ---------- */
  const split = t => {
      // what a reader calls one letter: in Thai a consonant keeps its vowel mark and its tone mark
      const L =
        typeof Intl != 'undefined' && Intl.Segmenter
          ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(t)].map(s => s.segment)
          : [...t];
      return L.filter(c => c.trim());
    },
    wordsOf = t => {
      const L = String(t || '')
        .split(/[\s,;/|>]+/)
        .map(split)
        .filter(w => w.length)
        .map(w => w.slice(0, 14))
        .slice(0, 12);
      return L.length ? L : [['A'], ['B']];
    };
  const TALL = 108,
    PAD = 44,
    cache = new Map(),
    asked = new Map();
  const faceOf = k => LT.FONTS.find(f => f[0] == k) || LT.FONTS[0];
  function fonts(face, text) {
    // is this typeface there already? if not, fetch it and draw again when it has come
    if (typeof document == 'undefined' || !document.fonts || !document.fonts.load) return true;
    const css = LT.css(faceOf(face)).replace('1em', '100px'),
      key = face + [...new Set(text)].sort().join('');
    if (asked.has(key)) return asked.get(key);
    asked.set(key, false);
    // Rendering already continues with the fallback. Only a real font arrival
    // should invalidate it, even if the response takes more than six seconds.
    Promise.resolve(LT.fetchCss([faceOf(face)]))
      .then(() => document.fonts.load(css, text))
      .then(faces => {
        if (!faces.length) return;
        asked.set(key, true);
        if (idea.again) idea.again();
      }, () => 0);
    return false;
  }
  const inks = new Map();
  function ink(ch, face, has) {
    // how large the drawn letter is, at 200 pixels
    const key = ch + '|' + face + has;
    if (inks.has(key)) return inks.get(key);
    let r;
    if (typeof document == 'undefined') r = { l: 0, r: 100 + (ch.codePointAt(0) % 5) * 14, u: 140, d: 0 };
    else {
      const x = document.createElement('canvas').getContext('2d');
      x.font = LT.css(faceOf(face)).replace('1em', '200px');
      const m = x.measureText(ch);
      r = {
        l: m.actualBoundingBoxLeft,
        r: m.actualBoundingBoxRight,
        u: m.actualBoundingBoxAscent,
        d: m.actualBoundingBoxDescent,
        font: x.font,
      };
    }
    r.w = max(12, r.l + r.r);
    r.h = max(12, r.u + r.d);
    if (inks.size >= 512) inks.delete(inks.keys().next().value);
    inks.set(key, r);
    return r;
  }
  function field(ch, face, has, aspect, line, masks) {
    // how far every place is from the letter, which is stretched to a box as wide as aspect and 1 high; less than 0 inside.
    // Places that the letter goes all the way round count as further away: there it grows slowly, and an O keeps its hole
    const step = round(log(aspect) / 0.16),
      a = exp(step * 0.16),
      key = [ch, face, has, step, line ? line.join() : ''].join('|');
    if (masks?.has(key)) return masks.get(key);
    if (!masks && cache.has(key)) return cache.get(key);
    const bw = max(6, round(TALL * a)),
      w = bw + 2 * PAD,
      h = TALL + 2 * PAD,
      m = ink(ch, face, has),
      on = new Uint8Array(w * h),
      [up, dn] = line || [m.u, m.d];
    if (typeof document == 'undefined') {
      const n = ch.codePointAt(0);
      for (let y = 0; y < TALL; y++)
        for (let x = 0; x < bw; x++) {
          const i = floor((3 * x) / bw),
            j = floor((5 * y) / TALL);
          if (i == 1 && j % 2 && n % 3 ? 0 : i != 1 || (n >> j) & 1 || j == 2) on[(y + PAD) * w + x + PAD] = 1;
        }
    } else {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(PAD, PAD);
      x.scale(bw / m.w, TALL / max(12, up + dn));
      x.font = m.font;
      x.fillText(ch, m.l, up);
      const D = x.getImageData(0, 0, w, h).data;
      for (let i = 0; i < on.length; i++) on[i] = D[4 * i + 3] > 127 ? 1 : 0;
    }
    const mask = { on, w, h, bw };
    if (masks) {
      masks.set(key, mask);
      return mask;
    }
    const f = distances(mask);
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(key, f);
    return f;
  }
  function distances({ on, w, h, bw }) {
    const off = on.map(v => 1 - v),
      out = G.far(off, w, h),
      inn = G.far(on, w, h),
      sea = new Uint8Array(w * h),
      Q = [0];
    sea[0] = 1;
    for (let t = 0; t < Q.length; t++) {
      const k = Q[t],
        i = k % w;
      for (const e of [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w])
        if (e >= 0 && e < w * h && !on[e] && !sea[e]) {
          sea[e] = 1;
          Q.push(e);
        }
    }
    const F = new Float32Array(w * h);
    for (let i = 0; i < F.length; i++) F[i] = (on[i] ? 0.5 - inn[i] : (out[i] - 0.5) * (sea[i] ? 1 : 2.4)) / TALL;
    for (let t = 0; t < 3; t++) {
      // the steps of the small picture are smoothed away
      const S = F.slice();
      for (let j = 1; j < h - 1; j++)
        for (let i = 1; i < w - 1; i++) {
          const k = j * w + i;
          F[k] =
            (4 * S[k] +
              2 * (S[k - 1] + S[k + 1] + S[k - w] + S[k + w]) +
              S[k - w - 1] +
              S[k - w + 1] +
              S[k + w - 1] +
              S[k + w + 1]) /
            16;
        }
    }
    return { F, w, h, bw };
  }
  function pairAt(c, face, has, step, masks) {
    const A = exp(step * 0.16);
    const F = [
      c.f < 0.999 ? field(c.z.a, face, has, A, c.z.la, masks) : null,
      c.f > 0.001 ? field(c.z.b, face, has, A, c.z.lb, masks) : null,
    ];
    if (c.z.a == c.z.b && c.z.la == c.z.lb) F[1] = null;
    if (!F[0] && !F[1]) F[0] = field(c.z.a, face, has, A, c.z.la, masks);
    return F;
  }
  const scaleStep = (c, w, h) => round(log(clamp(((c.x1 - c.x0) * w) / h, 0.06, 6)) / 0.16);
  const look_ = (f, u, v) => {
    // u and v: 0 to 1 across the box
    const x = PAD + u * f.bw - 0.5,
      y = PAD + v * TALL - 0.5,
      X = clamp(x, 0, f.w - 1.001),
      Y = clamp(y, 0, f.h - 1.001),
      i = X | 0,
      j = Y | 0,
      a = X - i,
      b = Y - j,
      k = j * f.w + i,
      F = f.F;
    return (
      (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) +
      (F[k + f.w] * (1 - a) + F[k + f.w + 1] * a) * b +
      (abs(x - X) + abs(y - Y)) / TALL
    );
  };
  function pairs(A, B) {
    // which letter becomes which. Letters that both words have stay; the others change in order; what is left over opens out of nothing
    const n = A.length,
      m = B.length,
      C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++)
        if (i || j)
          C[i][j] = min(
            i && j ? C[i - 1][j - 1] + (A[i - 1] == B[j - 1] ? 0 : 1) : 1e9,
            i ? C[i - 1][j] + 1.01 : 1e9,
            j ? C[i][j - 1] + 1.01 : 1e9,
          );
    const L = [];
    for (let i = n, j = m; i || j;)
      if (i && j && abs(C[i][j] - C[i - 1][j - 1] - (A[i - 1] == B[j - 1] ? 0 : 1)) < 1e-9) L.push([A[--i], B[--j]]);
      else if (i && abs(C[i][j] - C[i - 1][j] - 1.01) < 1e-9) L.push([A[--i], null]);
      else L.push([null, B[--j]]);
    return L.reverse();
  }

  const FACES = [
    'bold',
    'mitr',
    'bai',
    'serif',
    'hand',
    'pattaya',
    'bungee',
    'alfa',
    'rubik',
    'dela',
    'blackhan',
    'lalezar',
    'baloo',
  ];
  const idea = {
    id: 'words',
    name: 'Word into word',
    born: 'Letters that fit like tiles, and turn into other letters',
    by: 'Kaleidozoo',
    source: "Kaplan, Metamorphosis in Escher's art, Bridges 2008",
    colours: 'Lacquer',
    kinds: [
      ['rows', 'Row by row'],
      ['back', 'There and back'],
      ['read', 'As you read'],
      ['ring', 'Round a ring'],
    ],
    knobs: [
      { k: 'txt', label: 'Your words, with a space between them', text: 120, d: 'DAY NIGHT' },
      { k: 'rows', label: 'Rows', a: 3, b: 24, step: 1, d: 9 },
      { k: 'rep', label: 'Times in a row', a: 1, b: 8, step: 1, d: 2 },
      { k: 'fill', label: 'Letters grow together', a: 0, b: 1, step: 0.01, d: 0.45 },
      { k: 'hold', label: 'Rest at every word', a: 0, b: 0.9, step: 0.01, d: 0.25 },
      { k: 'gap', label: 'Line between', a: 0, b: 1, step: 0.01, d: 0.35 },
    ],
    more: [
      { k: 'face', label: 'Letters', list: FACES.map(k => [k, faceOf(k)[1]]), d: 'bold' },
      {
        k: 'ink',
        label: 'Colour changes with',
        list: [
          ['letter', 'Every letter'],
          ['word', 'Every word'],
          ['row', 'Every row'],
        ],
        d: 'letter',
      },
      { k: 'fit', label: 'Every letter as tall as its row', ck: 1, d: true },
    ],
    gen(q, R, look) {
      if (look?.letters) return look.letters;
      const scan = idea.scan(q, R, look);
      let step;
      do {
        step = scan.next();
        if (!step.done) look?.progress?.(step.value);
      } while (!step.done);
      return step.value;
    },
    clearFields() {
      cache.clear();
      inks.clear();
    },
    layout(q, rows, rep) {
      const p = q.p, W = wordsOf(p.txt), has = fonts(p.face, W.flat().join('')) ? 1 : 0;
      // the line that each letter of a word stands on, when they keep their own heights
      const lineOf = V => {
        if (p.fit) return null;
        const I = V.map(c => ink(c, p.face, has));
        return [max(...I.map(i => i.u)), max(...I.map(i => i.d))];
      };
      const ways = [];
      for (let i = 0; i < max(1, W.length - 1); i++) {
        const A = W[i],
          B = W[min(W.length - 1, i + 1)],
          la = lineOf(A),
          lb = lineOf(B);
        ways.push(
          pairs(A, B).map(([a, z]) => {
            const size = (c, l) => {
              const k = ink(c, p.face, has);
              return clamp(k.w / (l ? l[0] + l[1] : k.h), 0.32, 1.7);
            };
            return {
              a: a || z,
              b: z || a,
              la: a ? la : lb,
              lb: z ? lb : la,
              wa: a ? size(a, la) : 0,
              wb: z ? size(z, lb) : 0,
            };
          }),
        );
      }
      const ease = x => x * x * (3 - 2 * x),
        when = t => {
          // 0 to 1 -> between which two words, and how far
          const x = clamp(t, 0, 1) * (W.length - 1),
            i = clamp(floor(x), 0, ways.length - 1);
          if (W.length < 2) return [0, 0];
          return [i, ease(clamp((x - i - p.hold / 2) / (1 - p.hold), 0, 1))];
        };
      // every row: its letters from left to right
      const cells = [],
        line = [];
      for (let r = 0; r < rows; r++) {
        const L = [];
        for (let j = 0; j < rep; j++) {
          const v = rows > 1 ? r / (rows - 1) : 0,
            t = q.k == 'back' ? 1 - abs(2 * v - 1) : q.k == 'read' ? (r * rep + j) / max(1, rows * rep - 1) : v,
            [i, f] = when(t);
          ways[i].forEach((z, k) => {
            const e = z.wa * (1 - f) + z.wb * f;
            if (e > 0.03) L.push({ z, f, e, r, j, k });
          });
        }
        const sum = L.reduce((s, c) => s + c.e, 0);
        let x = 0;
        L.forEach((c, i) => {
          c.x0 = x / sum;
          x += c.e;
          c.x1 = x / sum;
          c.i = i;
          c.id = cells.length;
          cells.push(c);
        });
        line.push(L);
      }
      return { cells, line, W, has };
    },
    *scan(q, R, look) {
      const p = q.p,
        b = R.box,
        wide = b[2] - b[0],
        high = b[3] - b[1],
        st = max(1, max(wide, high) / (look && look.quick ? 330 : 640)),
        w = ceil(wide / st) + 1,
        h = ceil(high / st) + 1,
        ring = q.k == 'ring',
        m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
        rad = R.page ? min(wide, high) * 0.485 : hypot(wide, high) / 2,
        hole = R.page ? 0.2 : 0.1,
        rows = ring ? clamp(round(p.rows * 0.7), 2, 14) : p.rows,
        turns = Math.log(1 / hole), // rings of one shape: each is smaller than the one outside it by the same share
        rep = ring ? max(2, p.rep * 2) : p.rep;
      const { cells, line, W, has } = look?.layout || idea.layout(q, rows, rep);
      // On a rectangular page each cell has a fixed aspect ratio. Rasterize
      // each distinct glyph at its original resolution in the document. The
      // worker receives the masks and shared cell references, never a font.
      if (look?.prepareMasks) {
        const masks = new Map();
        for (const c of cells) {
          c.masks = pairAt(c, p.face, has, scaleStep(c, max(4, wide), high / rows), masks);
          if (masks.size > 64) return null;
          yield c.id / cells.length;
        }
        return { layout: { cells, line, W, has }, buffers: [...masks.values()].map(m => m.on.buffer) };
      }
      if (look?.layout) {
        for (const c of cells) {
          c.fields = c.masks.map(m => m && (m.field ||= distances(m)));
          yield 0.25 * (c.id + 1) / cells.length;
        }
      }
      // where the shape begins and ends at every height: the rows are stretched to it
      const L0 = new Float64Array(h),
        L1 = new Float64Array(h);
      for (let j = 0; j < h; j++) {
        let a = 1e9,
          c = -1e9;
        if (R.page) {
          a = b[0];
          c = b[2];
        } else
          for (let i = 0; i < w; i++)
            if (R.d(b[0] + i * st, b[1] + j * st) > 0) {
              a = min(a, b[0] + i * st);
              c = max(c, b[0] + i * st);
            }
        L0[j] = a;
        L1[j] = c;
      }
      if (!R.page) {
        for (let j = 0; j < h; j++)
          if (L1[j] < L0[j]) {
            L0[j] = j ? L0[j - 1] : m[0] - 1;
            L1[j] = j ? L1[j - 1] : m[0] + 1;
          }
        const e = max(2, round(high / rows / st / 3)); // no jumps: a letter bends, it does not break
        for (const A of [L0, L1])
          for (let t = 0; t < 3; t++) {
            const S = A.slice();
            for (let j = 0; j < h; j++) {
              let s = 0,
                n = 0;
              for (let k = max(0, j - e); k <= min(h - 1, j + e); k++) {
                s += S[k];
                n++;
              }
              A[j] = s / n;
            }
          }
      }
      const tall = ring ? 0 : high / rows,
        own = new Int32Array(w * h).fill(-1),
        val = new Float32Array(w * h).fill(-9),
        fields = new Map(),
        read = (c, x, wpx, y, hpx) => {
          // how far this place is from letter c, in page units
          const u = (x - c.x0) / (c.x1 - c.x0);
          let F = c.fields;
          if (!F) {
            const step = scaleStep(c, wpx, hpx), key = c.id * 64 + step + 32;
            F = fields.get(key);
            if (!F) {
              F = pairAt(c, p.face, has, step);
              fields.set(key, F);
            }
          }
          const s = F[0] ? look_(F[0], u, y) : 0,
            t = F[1] ? look_(F[1], u, y) : 0;
          return hpx * (F[0] && F[1] ? s * (1 - c.f) + t * c.f - 0.14 * c.f * (1 - c.f) : F[0] ? s : t); // half way a letter would be thin: it is given a little more
        },
        find = (L, x) => {
          let a = 0,
            c = L.length - 1;
          while (a < c) {
            const k = (a + c) >> 1;
            if (L[k].x1 <= x) a = k + 1;
            else c = k;
          }
          return a;
        },
        grow = p.fill * p.fill * 0.42,
        boxes = cells.map(() => [1e9, 1e9, -1, -1]);
      for (let j = 0; j < h; j++) {
        yield look?.layout ? 0.25 + 0.75 * j / h : j / h;
        const y = b[1] + j * st;
        for (let i = 0; i < w; i++) {
          const x = b[0] + i * st,
            edge = R.page ? 9 : R.d(x, y);
          if (edge < -2 * st) continue;
          let X, V, wpx, hpx;
          if (ring) {
            const d = hypot(x - m[0], y - m[1]) / rad;
            if (d > 1.02 || d < hole * 0.96) continue;
            V = (Math.log(1 / max(d, 1e-6)) / turns) * rows;
            X = atan2(x - m[0], m[1] - y) / TAU;
            X -= floor(X);
            wpx = TAU * d * rad;
            hpx = (d * rad * turns) / rows;
          } else {
            V = (y - b[1]) / tall;
            wpx = max(4, L1[j] - L0[j]);
            X = (x - L0[j]) / wpx;
            hpx = tall;
          }
          const r = clamp(floor(V), 0, rows - 1);
          let f1 = 1e9,
            f2 = 1e9,
            c1 = null;
          for (let e = -1; e < 2; e++) {
            const L = line[r + e];
            if (!L) continue;
            const v = V - r - e;
            if (v < -0.45 || v > 1.45) continue;
            const k = find(L, clamp(X, 0, 0.999999));
            for (let g = k - 1; g <= k + 1; g++) {
              if (e && g != k && abs(v - 0.5) > 0.75) continue;
              let c = L[g],
                X1 = X;
              if (!c) {
                if (!ring || L.length < 3) continue;
                c = L[(g + L.length) % L.length];
                X1 = g < 0 ? X + 1 : X - 1;
              }
              const before = fields.size, f = read(c, X1, wpx, v, hpx);
              if (fields.size != before) yield j / h;
              if (f < f1) {
                if (c != c1) f2 = f1;
                f1 = f;
                c1 = c;
              } else if (f < f2 && c != c1) f2 = f;
            }
          }
          if (!c1) continue;
          const gap = p.gap * hpx * 0.06 + 0.15 * st;
          let s = min(max(grow * hpx, 0.004 * hpx) - f1, (f2 - f1 - gap) / 2);
          if (!R.page) s = min(s, edge - 0.3 * st);
          if (ring) s = min(s, (1 - hypot(x - m[0], y - m[1]) / rad) * rad);
          const k = j * w + i;
          own[k] = c1.id;
          val[k] = s;
          if (s > 0) {
            const B = boxes[c1.id];
            B[0] = min(B[0], i);
            B[1] = min(B[1], j);
            B[2] = max(B[2], i);
            B[3] = max(B[3], j);
          }
        }
      }
      // outlines
      const items = [],
        n = 3;
      for (const c of cells) {
        if (c.id % 8 == 0) yield 1;
        const B = boxes[c.id];
        if (B[2] < 0) continue;
        const x0 = B[0] - 1,
          y0 = B[1] - 1,
          a = B[2] - B[0] + 3,
          e = B[3] - B[1] + 3,
          F = new Float32Array(a * e);
        for (let j = 0; j < e; j++)
          for (let i = 0; i < a; i++) {
            const u = x0 + i,
              v = y0 + j,
              k = v * w + u;
            F[j * a + i] =
              u < 0 || v < 0 || u >= w || v >= h
                ? -0.5 * st
                : own[k] == c.id
                  ? clamp(val[k], -4 * st, 4 * st)
                  : -clamp(abs(val[k]), 0.2 * st, 4 * st);
          }
        const P = G.trace(F, a, e, 0, b[0] + x0 * st, b[1] + y0 * st, st).filter(
          z => z.length > 3 && abs(G.areaOf(z)) > 6 * st * st,
        );
        if (!P.length) continue;
        const word = c.r * rep + c.j,
          t = p.ink == 'word' ? c.j + c.r : p.ink == 'row' ? c.r : c.i + c.r * 2,
          last = c.i == line[c.r].length - 1 && ring && p.ink == 'letter' && line[c.r].length % n == 1;
        items.push({ P, c: 1 + ((last ? t + 1 : t) % n), o: word / (rows * rep), g: 'w' + c.id });
      }
      const changes = max(0, W.length - 1);
      return {
        layers: [{ items }],
        clip: !ring,
        rule: [],
        facts: [
          ['Letters', String(items.length)],
          ['Words', W.map(x => x.join('')).join(' > ')],
          ['Changes', String(q.k == 'back' ? 2 * changes : changes)],
        ],
      };
    },
    how: () => [
      'Every place on the page belongs to the letter it is nearest to. So the letters grow until they meet, and one fits into the other like a tile.',
      'For every place we know how far it is from the old letter and from the new one. The rows between them take a little less of the first and a little more of the second.',
      'A letter that both words share stays where it is. If one word is longer, the extra letters open out of a thin line.',
    ],
    parts: { split, wordsOf, pairs },
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
