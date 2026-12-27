/* The craft studio: a grid on the page, pieces on it that can be picked up, and four steps from the choice of craft to a chart
   that somebody can work from. What a chart is lives in chart.js; here is what a hand and an eye need. */
(function (root) {
  'use strict';
  const C = root.Chart,
    M = root.Motifs,
    CO = root.Colour,
    PR = root.Prints,
    { min, max, abs, round, floor, ceil, hypot } = Math,
    clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    TAU = 2 * Math.PI;
  const KIT = [
    ['pick', 'Select', 'M6 3l12 9-6 1.200L15 20l-3 1-3-7-3 3.500z'],
    [
      'mot',
      'Motifs',
      'M12 20C5 15 3 11.500 3 8.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 9 1.500C21 11.500 19 15 12 20z',
    ],
    ['say', 'Words', 'M4 19L10 5l6 14M6 14.500h8M17 19v-7M20.500 19v-5'],
    ['pic', 'Picture', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01'],
    ['pen', 'Pencil', 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'],
    [
      'rub',
      'Erase',
      'M8 20l-4.300-4.300a1.500 1.500 0 0 1 0-2.100L13 4.300a1.500 1.500 0 0 1 2.100 0l4.600 4.600a1.500 1.500 0 0 1 0 2.100L11 20zM8.300 9.200l6.500 6.500M7 20h13',
    ],
  ];
  const DOES = [
    ['del', 'Delete', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
    ['dup', 'Copy', 'M9 9h11v11H9zM5 15H4V4h11v1'],
    ['flip', 'Mirror', 'M12 3v18M9 7L4 17h5zM15 7l5 10h-5z'],
    ['turn', 'Turn', 'M18 8.500A7 7 0 1 0 19 13M18.500 4.500v4.200h-4.200'],
    ['front', 'To front', 'M8 8h12v12H8zM4 14V4h10'],
    ['close', 'Done', 'M5 12.500l4.500 4.500L19 7'],
  ];
  root.Craft = h => {
    // h: what the page lends
    let G = null,
      sel = null,
      tool = 'mot',
      pen = 1,
      wide = 1,
      many = 4,
      view = 'chart',
      follow = false,
      said = '',
      n = 0;
    const D = () => h.D,
      esc = h.esc,
      svg = h.svg,
      nid = () => max(0, ...D().it.map(o => o.id)) + 1;
    const unit = () => [10 * C.aspect(D()), 10],
      edge = () => {
        const [cw, ch] = unit();
        return [(-D().w * cw) / 2, (-D().h * ch) / 2];
      },
      cellAt = p => {
        const [cw, ch] = unit(),
          [x, y] = edge();
        return [floor((p[0] - x) / cw), floor((p[1] - y) / ch)];
      };
    let of = null;
    const build = () => {
        of = D();
        G = C.compose(of);
        n++;
        if (sel) sel = D().it.find(o => o.id == sel.id) || null;
        if (pen >= D().cols.length) pen = 1;
      },
      fresh_ = () => {
        if (of !== D()) build();
      },
      after = () => {
        build();
        h.commit();
        h.dock();
        h.ask();
      },
      pick = o => {
        sel = o;
        h.dock();
        h.ask();
      };
    /* ---------- making and changing ---------- */
    const dressed = t => {
      const L = [t.gr];
      for (const c of [
        ...t.mix.map(PR.tint),
        ...t.mix
          .map(PR.of)
          .filter(Boolean)
          .map(q => q.d),
      ])
        if (L.length < 6 && L.every(d => CO.apart(c, d) > 0.1)) L.push(c);
      return L;
    };
    const fresh = () => {
      const s = h.SEASON,
        c =
          s && s.id == 'xmas'
            ? ['#fbf6e9', '#c8202f', '#1c5b3f', '#d9a441']
            : ['#fbf6e9', '#c8433a', '#1f6b6b', '#e0a93b'];
      return C.clean({ craft: 'cross', w: 48, h: 48, cols: c });
    };
    function add(o) {
      const d = D(),
        q = { ...o, id: nid() },
        [w, hh] = C.sizeOf(q),
        taken = d.it.some(z => !z.rep && z.x == -(w >> 1) && z.y == -(hh >> 1));
      q.x = -(w >> 1) + (taken ? 3 * d.it.length : 0);
      q.y = -(hh >> 1) + (taken ? 2 * d.it.length : 0);
      d.it.push(q);
      sel = q;
      after();
      return q;
    }
    const room = (w, hh) => {
        const d = D();
        return max(1, min(8, floor(min((d.w * 0.7) / w, (d.h * 0.7) / hh))));
      },
      addMotif = mot => {
        const m = M.read(mot),
          net = m.net;
        add({
          t: 'mot',
          mot,
          c: min(pen || 1, D().cols.length - 1),
          k: net ? 1 : room(m.w, m.h) > 1 ? max(1, room(m.w, m.h) >> 1) : 1,
          ...(net ? { rep: 'all' } : {}),
        });
      };
    function addWords(t) {
      t = t.trim();
      if (!t) return;
      const d = D(),
        mot = M.words(t, (d.w * C.aspect(d)) / d.h) || h.letters(t);
      if (!mot) {
        said = 'That is too long for one chart. Try fewer words.';
        h.dock();
        return;
      }
      said = '';
      const m = M.read(mot);
      if (m.w + 4 > d.w) d.w = min(C.MOST, m.w + 6);
      if (m.h + 4 > d.h) d.h = min(C.MOST, m.h + 6);
      add({ t: 'mot', mot, c: min(pen || 1, d.cols.length - 1), k: 1 });
      h.fit();
    }
    function addPicture(c, pal) {
      // a canvas becomes squares; its colours become the colours of the chart when there is nothing else on it
      const d = D(),
        a = C.aspect(d),
        k = min((d.w * a) / c.width, d.h / c.height) * (pal ? 1 : 1),
        w = clamp(round((c.width * k) / a), 1, C.MOST),
        hh = clamp(round(c.height * k), 1, C.MOST),
        f = max(1, min(4, ceil(4))),
        q = document.createElement('canvas');
      q.width = w * f;
      q.height = hh * f;
      const x = q.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, q.width, q.height);
      const px = x.getImageData(0, 0, q.width, q.height).data,
        own = !d.it.length,
        r = C.reduce(px, q.width, q.height, w, hh, many, own ? pal : d.cols);
      if (!r) {
        said = 'There is nothing to see in that picture.';
        h.dock();
        return;
      }
      if (own) {
        d.cols = r.cols.length > 1 ? r.cols : [r.cols[0], CO.lum(r.cols[0]) > 0.4 ? '#222222' : '#ffffff'];
      }
      said = '';
      add({ t: 'pix', w, h: hh, px: r.px, k: 1 });
      h.fit();
    }
    async function photo(f) {
      try {
        const b = await createImageBitmap(f),
          k = min(1, 900 / max(b.width, b.height)),
          c = document.createElement('canvas');
        c.width = max(1, round(b.width * k));
        c.height = max(1, round(b.height * k));
        c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
        addPicture(c);
      } catch (e) {
        said = 'That picture could not be read. Try a JPEG or a PNG.';
        h.dock();
      }
    }
    function knot() {
      tool = 'pick';
      const q = h.knot();
      if (!q) {
        said = 'There is no knot picture yet. Draw one first, then come back.';
        h.dock();
        return;
      }
      const d = D(),
        a = C.aspect(d),
        w = clamp(round(q.across), 40, C.MOST),
        hh = round((w * a * q.c.height) / q.c.width);
      if (!d.it.length) {
        const f = min(1, C.MOST / hh);
        d.w = max(d.w, round(w * f));
        d.h = max(d.h, round(hh * f));
        d.w = clamp(round(w * f), C.FEW, C.MOST);
        d.h = clamp(round(hh * f), C.FEW, C.MOST);
      }
      addPicture(q.c, q.pal.slice(0, C.COLS));
    }
    /* dots by hand go into one piece that lies on top and grows where it has to */
    function dots(L, c) {
      const d = D(),
        [cx, cy] = C.home(d);
      let o = d.it[d.it.length - 1];
      if (!o || !o.ink) {
        o = { id: nid(), t: 'pix', ink: true, x: L[0][0] - cx, y: L[0][1] - cy, w: 1, h: 1, px: '.', k: 1 };
        d.it.push(o);
      }
      const P = [];
      for (const [x, y] of L)
        for (let i = 0; i < wide; i++)
          for (let j = 0; j < wide; j++) {
            const u = x + i - (wide >> 1),
              v = y + j - (wide >> 1);
            if (u >= 0 && v >= 0 && u < d.w && v < d.h) P.push([u - cx, v - cy]);
          }
      if (!P.length) return;
      const x0 = min(o.x, ...P.map(p => p[0])),
        y0 = min(o.y, ...P.map(p => p[1])),
        x1 = max(o.x + o.w, ...P.map(p => p[0] + 1)),
        y1 = max(o.y + o.h, ...P.map(p => p[1] + 1)),
        w = x1 - x0,
        hh = y1 - y0;
      let A = [...o.px];
      if (w != o.w || hh != o.h) {
        const B = Array(w * hh).fill('.');
        for (let j = 0; j < o.h; j++)
          for (let i = 0; i < o.w; i++) B[(j + o.y - y0) * w + i + o.x - x0] = A[j * o.w + i];
        A = B;
      }
      for (const [x, y] of P) A[(y - y0) * w + x - x0] = String(c);
      Object.assign(o, { x: x0, y: y0, w, h: hh, px: A.join('') });
      G = C.compose(d);
      n++;
    }
    const between = (a, b) => {
      const o = [],
        k = max(abs(b[0] - a[0]), abs(b[1] - a[1]), 1);
      for (let i = 0; i <= k; i++)
        o.push([round(a[0] + ((b[0] - a[0]) * i) / k), round(a[1] + ((b[1] - a[1]) * i) / k)]);
      return o;
    };
    /* ---------- on the page ---------- */
    const frame = () => {
        const [cw, ch] = unit(),
          [x, y] = edge(),
          [a, b, w, hh] = C.boxOf(D(), sel),
          e = 5 / h.V.k,
          l = (66 * h.fat) / h.V.k;
        let q = [x + a * cw - e, y + b * ch - e, x + (a + w) * cw + e, y + (b + hh) * ch + e];
        const u = max(0, l - q[2] + q[0]) / 2,
          v = max(0, l - q[3] + q[1]) / 2;
        return [q[0] - u, q[1] - v, q[2] + u, q[3] + v];
      },
      grips = () => {
        const b = frame();
        return [
          [b[0], b[1]],
          [b[2], b[1]],
          [b[2], b[3]],
          [b[0], b[3]],
        ];
      };
    const layer = document.createElement('canvas');
    let had = '',
      cost = 0,
      from = null,
      resting = 0,
      rested = false; // cost: how long the last drawing took; from: how the page lay then
    function tick() {
      const { cv, cx: c, W, H, V } = h,
        d = devicePixelRatio || 1;
      if (!W) return;
      fresh_();
      if (cv.width != round(W * d) || cv.height != round(H * d)) {
        cv.width = round(W * d);
        cv.height = round(H * d);
      }
      const [cw, ch] = unit(),
        [x0, y0] = edge(),
        at = h.step == 'make',
        q = D(),
        key = [n, cv.width, cv.height, view, at, q.craft, q.cols.join(), q.w, q.h].join('|'),
        moved = !from || from.k != V.k || from.x != V.x || from.y != V.y;
      if (had != key || (moved && (cost < 26 || rested))) {
        const t = performance.now();
        had = key;
        rested = false;
        from = { ...V };
        clearTimeout(resting);
        layer.width = cv.width;
        layer.height = cv.height;
        const l = layer.getContext('2d');
        l.fillStyle = '#0d343b';
        l.fillRect(0, 0, layer.width, layer.height);
        l.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
        const clip = [
          floor((-V.x / V.k - x0) / cw),
          ceil(((W - V.x) / V.k - x0) / cw),
          floor((-V.y / V.k - y0) / ch),
          ceil(((H - V.y) / V.k - y0) / ch),
        ];
        C.draw(l, q, G, { x: x0, y: y0, cw, ch, px: V.k * d, look: view == 'look', sign: true, clip });
        if (view != 'look') numbers(l, q, x0, y0, cw, ch, V.k);
        cost = performance.now() - t;
      } else if (moved) {
        clearTimeout(resting);
        resting = setTimeout(() => {
          rested = true;
          h.ask();
        }, 110);
      } // a slow device moves the picture it has, and draws it anew when the hand rests
      const f = V.k / from.k;
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (f != 1 || from.x != V.x || from.y != V.y) {
        c.fillStyle = '#0d343b';
        c.fillRect(0, 0, cv.width, cv.height);
      }
      c.setTransform(f, 0, 0, f, (V.x - from.x * f) * d, (V.y - from.y * f) * d);
      c.drawImage(layer, 0, 0);
      c.setTransform(V.k * d, 0, 0, V.k * d, V.x * d, V.y * d);
      if (at && follow) {
        const r = C.rows(q, G)[clamp(q.row, 0, q.h - 1)],
          y = y0 + r.y * ch,
          w = q.w * cw;
        c.fillStyle = 'rgba(8,30,34,.62)';
        c.fillRect(x0, y0, w, y - y0);
        c.fillRect(x0, y + ch, w, y0 + q.h * ch - y - ch);
        c.strokeStyle = '#ff7a5c';
        c.lineWidth = 3 / V.k;
        c.strokeRect(x0 - 2 / V.k, y - 1 / V.k, w + 4 / V.k, ch + 2 / V.k);
        const s = 11 / V.k,
          X = r.left ? x0 - 2 * s : x0 + w + 2 * s,
          k = r.left ? 1 : -1;
        c.fillStyle = '#ff7a5c';
        c.beginPath();
        c.moveTo(X, y + ch / 2 - s * 0.8);
        c.lineTo(X + k * 1.4 * s, y + ch / 2);
        c.lineTo(X, y + ch / 2 + s * 0.8);
        c.fill();
      }
      if (h.step == 'design' && sel && !(act_ && act_.ink)) {
        const b = frame();
        c.strokeStyle = '#ff7a5c';
        c.lineWidth = 2 / V.k;
        c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        h.badges(c, grips(), V.k, d);
      }
      if (h.step == 'design' && near && /pen|rub/.test(tool)) {
        const e = wide >> 1;
        c.strokeStyle = '#14242b';
        c.lineWidth = 2 / V.k;
        c.strokeRect(x0 + (near[0] - e) * cw, y0 + (near[1] - e) * ch, wide * cw, wide * ch);
      }
    }
    function numbers(c, q, x0, y0, cw, ch, k) {
      const f = 12 / k,
        turns = /knit|crochet/.test(q.craft),
        up = q.craft != 'cross';
      if (min(cw, ch) * k < 2.6) return;
      c.fillStyle = '#b4cbc8';
      c.font = `${f}px "IBM Plex Sans",sans-serif`;
      c.textBaseline = 'middle';
      const each = ch * k > 13;
      for (let j = 0; j < q.h; j++) {
        const m = up ? q.h - j : j + 1,
          y = y0 + (j + 0.5) * ch,
          left = !turns || (!q.round && m % 2 == 0);
        if (!((turns && each) || m % 10 == 0 || m == 1)) continue;
        c.textAlign = left ? 'right' : 'left';
        c.fillText(m, left ? x0 - 7 / k : x0 + q.w * cw + 7 / k, y);
      }
      c.textAlign = 'center';
      for (let i = 0; i < q.w; i++) {
        const m = turns ? q.w - i : i + 1;
        if (m % 10 == 0 || m == 1) c.fillText(m, x0 + (i + 0.5) * cw, y0 - 10 / k);
      }
      if (q.craft == 'cross') {
        c.fillStyle = '#ff7a5c';
        const s = 5 / k;
        for (const [x, y, u, v] of [
          [0, y0 - 20 / k, 1, 0],
          [x0 - 26 / k, 0, 0, 1],
        ]) {
          const mx = u ? x0 + (q.w * cw) / 2 : x,
            my = u ? y : y0 + (q.h * ch) / 2;
          c.beginPath();
          c.moveTo(mx - (u ? s : 0), my - (v ? s : 0));
          c.lineTo(mx + (u ? s : 0), my + (v ? s : 0));
          c.lineTo(mx + (v ? s * 1.5 : 0), my + (u ? s * 1.5 : 0));
          c.fill();
        }
      }
    }
    let near = null,
      act_ = null;
    const hover = p => {
      const q = /pen|rub/.test(tool) && h.step == 'design' ? cellAt(p) : null;
      if ((q || '') + '' != (near || '') + '') {
        near = q;
        h.ask();
      }
      const over =
        h.step == 'design' &&
        ((sel && grips().some(g => hypot(g[0] - p[0], g[1] - p[1]) * h.V.k < 18)) || C.hit(D(), ...cellAt(p)));
      h.cv.style.cursor = q ? 'crosshair' : over ? 'pointer' : 'grab';
    };
    function down(p) {
      if (h.step != 'design') return null;
      const q = cellAt(p),
        d = D();
      if (sel && !/pen|rub/.test(tool)) {
        const i = grips().findIndex(g => hypot(g[0] - p[0], g[1] - p[1]) * h.V.k < 14 * h.fat + 6);
        if (i >= 0) return (act_ = { craft: 1, badge: i, p, k: sel.k || 1, box: C.boxOf(d, sel), moved: 0 });
      }
      if (/pen|rub/.test(tool)) {
        if (q[0] < 0 || q[1] < 0 || q[0] >= d.w || q[1] >= d.h) return null;
        sel = null;
        act_ = { craft: 1, ink: 1, last: q, moved: 1 };
        dots([q], tool == 'rub' ? 0 : pen);
        return act_;
      }
      const o = C.hit(d, ...q);
      if (!o) {
        if (sel) pick(null);
        return null;
      }
      if (o != sel) {
        sel = o;
        h.dock();
      }
      return (act_ = { craft: 1, move: 1, p, x: o.x, y: o.y, moved: 0 });
    }
    function move(a, p) {
      const [cw, ch] = unit();
      if (a.ink) {
        const q = cellAt(p);
        near = q;
        if (q + '' != a.last + '') {
          dots(between(a.last, q), tool == 'rub' ? 0 : pen);
          a.last = q;
        }
        return;
      }
      if (!sel) return;
      if (a.move) {
        const x = a.x + round((p[0] - a.p[0]) / cw),
          y = a.y + round((p[1] - a.p[1]) / ch);
        if (x != sel.x || y != sel.y) {
          sel.x = x;
          sel.y = y;
          a.moved = 1;
          build();
        }
        return;
      }
      if (a.badge == 2) {
        const [x, y] = edge(),
          [bx, by, bw, bh] = a.box,
          mx = x + (bx + bw / 2) * cw,
          my = y + (by + bh / 2) * ch,
          f = hypot(p[0] - mx, p[1] - my) / (hypot(a.p[0] - mx, a.p[1] - my) || 1),
          k = clamp(round(a.k * f), 1, 8);
        if (k != sel.k) {
          resize(k);
          a.moved = 1;
          build();
        }
      } else if (hypot(p[0] - a.p[0], p[1] - a.p[1]) * h.V.k > 12) a.moved = 1;
    }
    const resize = k => {
        const [w, hh] = C.sizeOf(sel);
        sel.k = k;
        const [u, v] = C.sizeOf(sel);
        sel.x += (w - u) >> 1;
        sel.y += (hh - v) >> 1;
      },
      turn = () => {
        const [w, hh] = C.sizeOf(sel);
        sel.turn = ((sel.turn || 0) + 1) % 4;
        const [u, v] = C.sizeOf(sel);
        sel.x += (w - u) >> 1;
        sel.y += (hh - v) >> 1;
      };
    function up(a) {
      act_ = null;
      if (a.badge != null && !a.moved) {
        DO[['del', 'dup', 'more', 'turn'][a.badge]]();
        return;
      }
      if (a.moved || a.ink) after();
    }
    const DO = {
      del() {
        if (!sel) return;
        D().it = D().it.filter(o => o != sel);
        sel = null;
        after();
      },
      dup() {
        if (!sel) return;
        const q = { ...sel, id: nid(), x: sel.x + 4, y: sel.y + 4 };
        D().it.push(q);
        sel = q;
        after();
      },
      flip() {
        if (sel) {
          sel.flip = !sel.flip;
          after();
        }
      },
      turn() {
        if (sel) {
          turn();
          after();
        }
      },
      more() {
        if (sel) {
          resize(sel.k >= 8 ? 1 : (sel.k || 1) + 1);
          after();
        }
      },
      less() {
        if (sel && sel.k > 1) {
          resize(sel.k - 1);
          after();
        }
      },
      front() {
        if (sel) {
          D().it = [...D().it.filter(o => o != sel), sel];
          after();
        }
      },
      close() {
        pick(null);
      },
      wipe() {
        D().it = [];
        sel = null;
        after();
      },
      next() {
        h.goStep('design');
      },
      words() {
        const t = document.getElementById('words');
        if (t) {
          const v = t.value;
          t.value = '';
          addWords(v);
        }
      },
      photo() {
        h.file(photo);
      },
      knot,
      addcol() {
        const d = D();
        if (d.cols.length >= C.COLS) return;
        const L = CO.partners(d.cols[1], 'three', d.cols[0])
          .concat(CO.partners(d.cols[1], 'near', d.cols[0]))
          .map(PR.tint);
        d.cols.push(L.find(c => d.cols.every(q => CO.apart(c, q) > 0.1)) || '#7f8f99');
        after();
      },
      rmcol(v) {
        const d = D(),
          i = +v;
        if (d.cols.length < 3 || !i) return;
        d.cols.splice(i, 1);
        for (const o of d.it) {
          if (o.t == 'mot') {
            if (o.c == i) o.c = 1;
            else if (o.c > i) o.c--;
          } else o.px = [...o.px].map(c => (c == '.' ? c : +c == i ? '0' : +c > i ? String(c - 1) : c)).join('');
        }
        after();
      },
      mix() {
        const d = D(),
          L = d.cols.slice(1);
        let m;
        do
          m = L.map(c => [Math.random(), c])
            .sort((a, b) => a[0] - b[0])
            .map(q => q[1]);
        while (L.length > 1 && m.join() == L.join());
        d.cols = [d.cols[0], ...m];
        after();
      },
      follow() {
        follow = !follow;
        if (follow) look();
        h.dock();
        h.ask();
      },
      nextrow() {
        step(1);
      },
      lastrow() {
        step(-1);
      },
      pdf: () => files('pdf'),
      png: () => files('png'),
      json: () => files('json'),
    };
    const step = k => {
        const d = D();
        d.row = clamp(d.row + k, 0, d.h - 1);
        h.commit();
        h.dock();
        look();
        h.ask();
      },
      look = () => {
        const d = D(),
          [, ch] = unit(),
          [, y0] = edge(),
          r = C.rows(d, G)[clamp(d.row, 0, d.h - 1)],
          y = (y0 + (r.y + 0.5) * ch) * h.V.k + h.V.y;
        if (y < 40 || y > h.H - 40) {
          h.V.y += h.H / 2 - y;
          h.ask();
        }
      }; // the row in hand stays in view
    function click(e) {
      const d = D(),
        v = e.v;
      said = /words|photo|knot/.test(e.cf) ? said : '';
      if (DO[e.cf]) {
        DO[e.cf](v);
        return;
      }
      switch (e.cf) {
        case 'craft':
          d.craft = v;
          h.V.k && (build(), h.fit());
          after();
          return;
        case 'count':
          d.count = +v;
          after();
          return;
        case 'round':
          d.round = v == '1';
          after();
          return;
        case 'hold':
          d.hold = !d.hold;
          after();
          return;
        case 'tool':
          tool = v;
          if (/pen|rub/.test(v)) sel = null;
          h.dock();
          h.ask();
          return;
        case 'mot':
          addMotif(v);
          return;
        case 'many':
          many = +v;
          h.dock();
          return;
        case 'wide':
          wide = +v;
          h.dock();
          return;
        case 'c':
          if (sel && sel.t == 'mot' && !/pen/.test(tool)) {
            sel.c = +v;
            pen = +v || pen;
            after();
          } else {
            pen = +v;
            h.dock();
          }
          return;
        case 'rep':
          if (sel) {
            if (v) sel.rep = v;
            else delete sel.rep;
            after();
          }
          return;
        case 'view':
          view = v;
          h.see(view);
          h.ask();
          return;
        case 'pal': {
          const [f, i] = v.split(':'),
            t = h.FEASTS.find(q => q.id == f).themes[i],
            L = dressed(t);
          while (L.length < d.cols.length) {
            const q = CO.mates(L[L.length - 1])
              .map(m => m[1])
              .find(c => L.every(z => CO.apart(z, c) > 0.08));
            L.push(q || '#888888');
          }
          d.cols = L.slice(0, max(2, d.cols.length));
          after();
        }
      }
    }
    function input(e, live) {
      const d = D(),
        k = e.target.dataset.cfn,
        v = e.target.type == 'color' ? e.target.value : +e.target.value,
        o = e.target.nextElementSibling;
      if (o && o.localName == 'output') o.textContent = o.dataset.u ? v + o.dataset.u : v;
      if (/^col/.test(k)) {
        d.cols[+k.slice(3)] = v;
        e.target.parentNode.style.background = v;
      } else if (k == 'w' || k == 'h') d[k] = v;
      else if (k == 'sts' || k == 'rws') d.g[d.craft][k == 'sts' ? 0 : 1] = v;
      build();
      if (/^(w|h|sts|rws)$/.test(k)) {
        h.fit();
        had = '';
        const s = document.getElementById('cm');
        if (s) s.textContent = sized();
      }
      if (live) h.ask();
      else after();
    }
    function key(k, e) {
      const m = e.ctrlKey || e.metaKey;
      if (h.step != 'design') {
        if (h.step == 'make' && follow && /^arrow(up|down)$/.test(k)) {
          step(k == 'arrowup' ? 1 : -1);
          return true;
        }
        return false;
      }
      if (sel && /delete|backspace/.test(k)) {
        DO.del();
        return true;
      }
      if (sel && /^arrow/.test(k)) {
        sel.x += k == 'arrowleft' ? -1 : k == 'arrowright' ? 1 : 0;
        sel.y += k == 'arrowup' ? -1 : k == 'arrowdown' ? 1 : 0;
        after();
        return true;
      }
      if (k == 'escape' && sel) {
        pick(null);
        return true;
      }
      const t = { v: 'pick', m: 'mot', w: 'say', p: 'pen', b: 'pen', e: 'rub' }[k];
      if (t && !m) {
        click({ cf: 'tool', v: t });
        return true;
      }
      return false;
    }
    /* ---------- the four steps ---------- */
    const slide = (k, t, a, b, v, u = '') =>
        `<label class="sl"><span>${t}</span><input type="range" data-cfn="${k}" min="${a}" max="${b}" value="${v}"><output data-u="${u}">${v}${u}</output></label>`,
      seg = (k, L, v) =>
        `<div class="seg" role="group">${L.map(([a, t]) => `<button type="button" data-cf="${k}" data-v="${a}" aria-pressed="${String(a) == String(v)}">${t}</button>`).join('')}</div>`,
      sized = () => {
        const d = D(),
          [w, hh] = C.size(d);
        return `Finished size: ${C.cm(w)} by ${C.cm(hh)} cm`;
      };
    const yarns = (on, k = 'c') =>
        `<div class="sws">${D()
          .cols.map(
            (c, i) =>
              `<button type="button" data-cf="${k}" data-v="${i}" aria-pressed="${on == i}" aria-label="${C.KEY[i]}, ${C.names(D().cols)[i]}" title="${C.names(D().cols)[i]}"><i style="background:${c}"></i></button>`,
          )
          .join('')}</div>`,
      act = (k, t, p, off) =>
        `<button type="button" data-cf="${k}"${off ? ' disabled' : ''}>${svg(p)}<span>${t}</span></button>`;
    const pic = (k, mot) => {
      const d = min(2, devicePixelRatio || 1);
      return `<canvas data-mots="${esc(mot)}" width="${58 * d}" height="${48 * d}" style="width:58px;height:48px" aria-hidden="true"></canvas>`;
    };
    const STEP = {
      craft() {
        const d = D(),
          g = d.g[d.craft];
        return `<div class="crafts">${Object.entries(C.CRAFTS)
          .map(
            ([k, c]) =>
              `<button type="button" data-cf="craft" data-v="${k}" aria-pressed="${d.craft == k}"><canvas data-craft="${k}" width="300" height="168" aria-hidden="true"></canvas><b>${c.name}</b><small>${c.what}</small></button>`,
          )
          .join(
            '',
          )}</div><p class="note slim">${C.CRAFTS[d.craft].what}</p><p class="big" id="cm">${sized()}</p>${slide('w', d.craft == 'weave' ? 'Threads across' : 'Stitches across', 8, C.MOST, d.w)}${slide('h', d.craft == 'weave' ? 'Picks' : 'Rows', 8, C.MOST, d.h)}
${
  d.craft == 'cross'
    ? `<div><p class="lab">Squares to an inch (Aida count)</p>${seg(
        'count',
        C.COUNTS.map(c => [c, c]),
        d.count,
      )}</div>`
    : `${slide('sts', d.craft == 'weave' ? 'Threads in 10 cm' : 'Stitches in 10 cm', d.craft == 'weave' ? 20 : 8, d.craft == 'weave' ? 160 : 44, g[0])}${slide('rws', d.craft == 'weave' ? 'Picks in 10 cm' : 'Rows in 10 cm', d.craft == 'weave' ? 20 : 8, d.craft == 'weave' ? 160 : 60, g[1])}${
        d.craft == 'weave'
          ? `<label class="ck"><input type="checkbox" data-cfk="hold"${d.hold ? ' checked' : ''}> Hold every thread, so that the cloth keeps together</label>`
          : `<p class="note">Knit or crochet a small square first and count it. The size above depends on it.</p>${seg(
              'round',
              [
                [0, 'To and fro'],
                [1, 'In the round'],
              ],
              d.round ? 1 : 0,
            )}`
      }`
}<button type="button" class="main" data-cf="next">Next: put something on it</button>`;
      },
      design() {
        const d = D(),
          top = `<div class="kit" role="toolbar" aria-label="Tools">${KIT.map(([k, t, p]) => `<button type="button" data-cf="tool" data-v="${k}" aria-pressed="${tool == k}">${svg(p)}<span>${t}</span></button>`).join('')}</div>`,
          note = said ? `<p class="note" role="status">${esc(said)}</p>` : '',
          one = sel
            ? `${sel.t == 'mot' && d.craft != 'weave' ? yarns(sel.c) : ''}${
                sel.ink
                  ? ''
                  : seg(
                      'rep',
                      [
                        ['', 'Once'],
                        ['row', 'In a row'],
                        ['all', 'All over'],
                      ],
                      sel.rep || '',
                    )
              }`
            : '';
        if (tool == 'pick')
          return (
            top +
            (sel
              ? `<h2 class="broad">${sel.t == 'mot' ? esc(M.nameOf(sel.mot)) : sel.ink ? 'Your pencil marks' : 'Picture'}, selected</h2><div class="kit do" role="group" aria-label="The selected piece">${DOES.map(([k, t, p]) => act(k, t, p)).join('')}</div>${one}<div class="row broad"><button type="button" data-cf="less"${sel.k > 1 ? '' : ' disabled'}>Smaller</button><button type="button" data-cf="more"${sel.k < 8 ? '' : ' disabled'}>Larger</button></div>`
              : `<p class="note">${d.it.length ? 'Tap a piece to select it. Its corners delete, copy, size and turn it.' : 'There is nothing on the grid yet. Take a motif, words or a picture.'}</p>${d.it.length ? '<div class="row"><button type="button" data-cf="wipe">Clear the grid</button></div>' : ''}`)
          );
        if (tool == 'mot')
          return (
            top +
            one +
            `<div class="mots run">${[
              ['pic', 'Pictures'],
              ['net', 'Patterns for a whole piece'],
            ]
              .map(
                ([g, t]) =>
                  `<h2>${t}</h2>` +
                  M.LIST.filter(l => l[2] == g)
                    .map(
                      ([k, t]) =>
                        `<button type="button" data-cf="mot" data-v="${k}">${pic(k, k)}<span>${esc(t)}</span></button>`,
                    )
                    .join(''),
              )
              .join('')}</div>`
          );
        if (tool == 'say')
          return (
            top +
            `<div class="say"><input type="text" id="words" maxlength="60" placeholder="Merry Christmas" aria-label="Your words" autocomplete="off" enterkeyhint="done"><button type="button" data-cf="words">Add</button></div>${note}${one}`
          );
        if (tool == 'pic')
          return (
            top +
            `<div><p class="lab">Colours to use</p>${seg(
              'many',
              [2, 3, 4, 5, 6].map(k => [k, k]),
              many,
            )}</div><div class="row"><button type="button" data-cf="photo">From a photo</button><button type="button" data-cf="knot">From my knot picture</button></div>${note}<p class="note">The picture stays on your device.</p>`
          );
        return (
          top +
          (tool == 'pen' ? yarns(pen) : '<p class="note">Rub over squares to make them ground again.</p>') +
          `<div><p class="lab">Width</p>${seg(
            'wide',
            [
              [1, '1 square'],
              [2, '2'],
              [3, '3'],
              [5, '5'],
            ],
            wide,
          )}</div>`
        );
      },
      yarn() {
        const d = D(),
          U = C.used(d, G),
          N = C.names(d.cols),
          weave = d.craft == 'weave',
          L = weave ? d.cols.slice(0, 2) : d.cols,
          f = h.FEASTS.find(q => q.id == h.feast) || h.FEASTS[0];
        return `<div class="yarns">${L.map((c, i) => {
          const u = U.find(q => q.c == i);
          return `<div><label class="own1" style="background:${c};color:${C.onto(c)}">${C.KEY[i]}<input type="color" data-cfn="col${i}" value="${c}" aria-label="Colour ${C.KEY[i]}"></label><span>${esc(N[i])}<small>${weave ? (i ? 'warp, upright' : 'weft, level') : !i && d.craft == 'cross' ? 'the bare cloth' : u ? `${u.n.toLocaleString('en')} stitches` : 'not used yet'}</small></span>${i && !weave && d.cols.length > 2 ? `<button type="button" class="sq" data-cf="rmcol" data-v="${i}" aria-label="Remove colour ${C.KEY[i]}">${svg(DOES[0][2])}</button>` : ''}</div>`;
        }).join(
          '',
        )}</div>${weave ? '' : `<div class="row">${d.cols.length < C.COLS ? '<button type="button" data-cf="addcol">Add a colour</button>' : ''}${d.cols.length > 2 ? '<button type="button" data-cf="mix">Shuffle</button>' : ''}</div>`}<h2>Colours that go together</h2><div class="chips" role="group">${h.FEASTS.map(q => `<button type="button" data-feast="${q.id}" aria-pressed="${q == f}">${esc(q.name)}</button>`).join('')}</div><div class="pals">${f.themes
          .map(
            (t, i) =>
              `<button type="button" data-cf="pal" data-v="${f.id}:${i}"><i>${dressed(t)
                .slice(0, max(3, d.cols.length))
                .map(c => `<b style="background:${c}"></b>`)
                .join('')}</i>${esc(t.name)}</button>`,
          )
          .join('')}</div>`;
      },
      make() {
        const d = D(),
          R = C.rows(d, G),
          r = R[clamp(d.row, 0, d.h - 1)],
          K = C.CRAFTS[d.craft];
        if (follow)
          return `<p class="big">${C.title(d, r)} of ${d.h}</p><p class="note">${esc(C.way(d, r) || 'lift these threads, counted from the left')}</p><div class="half2"><button type="button" data-cf="lastrow"${d.row ? '' : ' disabled'}>Back</button><button type="button" class="main" data-cf="nextrow"${d.row < d.h - 1 ? '' : ' disabled'}>Next ${d.round && /knit|crochet/.test(d.craft) ? 'round' : K.row.toLowerCase()}</button></div><div class="runs">${
            d.craft == 'weave'
              ? `<p>${esc(C.words(d, r))}</p>`
              : C.groups(r.runs)
                  .map(g => {
                    const L = g.runs
                      .map(
                        ([c, k]) =>
                          `<span><i style="background:${d.cols[c]};color:${C.onto(d.cols[c])}">${C.KEY[c]}</i>${k}</span>`,
                      )
                      .join('');
                    return g.times > 1 ? `<div>${L}<b>${g.times} times</b></div>` : L;
                  })
                  .join('')
          }</div><button type="button" data-cf="follow">Close the row counter</button>`;
        return `<div><p class="big">${sized()}</p><p class="note">${K.name}, ${d.w} by ${d.h} ${K.stitch[1]}, ${C.used(d, G).length} colours</p></div><button type="button" class="main" data-cf="pdf">Save the pattern (PDF)</button><div class="half2"><button type="button" data-cf="png">Picture of it</button><button type="button" data-cf="follow">Row by row</button></div>${said ? `<p class="note" role="status">${esc(said)}</p>` : '<p class="note">The PDF holds the chart with signs for every colour, the amounts, and every row in words.</p>'}<h2>Before you begin</h2><ul class="tips">${C.notes(
          d,
          G,
        )
          .map(t => `<li>${esc(t)}</li>`)
          .join('')}</ul><button type="button" class="ln" data-cf="json">Save a file to open here again</button>`;
      },
    };
    /* ---------- pictures ---------- */
    const little = new Map();
    function pictures(L) {
      for (const c of L) {
        const k = c.dataset.craft;
        if (!k) continue;
        const d = D(),
          key = k + d.cols.slice(0, 2).join();
        if (!little.has(key)) {
          const q = C.clean({
              craft: k,
              w: 26,
              h: k == 'knit' ? 16 : 15,
              cols: d.cols.slice(0, 2),
              hold: false,
              g: { knit: [20, 23], crochet: [20, 21], weave: [20, 20] },
              it: [
                { t: 'mot', mot: 'heart', x: -5, y: -5, c: 1 },
                { t: 'mot', mot: 'heart', x: -20, y: -5, c: 1 },
                { t: 'mot', mot: 'heart', x: 10, y: -5, c: 1 },
              ],
            }),
            b = document.createElement('canvas');
          b.width = 300;
          b.height = 168;
          const cw = 300 / q.w,
            ch = cw / C.aspect(q);
          C.draw(b.getContext('2d'), q, C.compose(q), { x: 0, y: (168 - ch * q.h) / 2, cw, ch, look: true, px: 1 });
          little.set(key, b);
        }
        c.getContext('2d').drawImage(little.get(key), 0, 0);
      }
    }
    function poster(d, g, lk, long = 1800, bare) {
      // the chart or the finished look as a picture, with its key
      const a = C.aspect(d),
        ch = max(4, floor(min(long / (d.w * a), long / d.h, 34))),
        cw = ch * a,
        m = bare ? 0 : 46,
        W = round(d.w * cw + 2 * m),
        U = C.used(d, g),
        per = max(1, floor((W - 2 * m) / 230)),
        H = round(d.h * ch + 2 * m + (bare || lk ? 0 : ceil(U.length / per) * 40 + 16)),
        c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, W, H);
      C.draw(x, d, g, { x: m, y: m, cw, ch, look: lk, sign: true, px: 1 });
      if (bare || lk) return c;
      x.fillStyle = '#333';
      x.font = '14px "IBM Plex Sans",sans-serif';
      const turns = /knit|crochet/.test(d.craft),
        up = d.craft != 'cross';
      x.textBaseline = 'middle';
      for (let j = 0; j < d.h; j++) {
        const n = up ? d.h - j : j + 1,
          left = !turns || (!d.round && n % 2 == 0);
        if (!((turns && ch > 15) || n % 10 == 0 || n == 1)) continue;
        x.textAlign = left ? 'right' : 'left';
        x.fillText(n, left ? m - 8 : m + d.w * cw + 8, m + (j + 0.5) * ch);
      }
      x.textAlign = 'center';
      for (let i = 0; i < d.w; i++) {
        const n = turns ? d.w - i : i + 1;
        if (n % 10 == 0 || n == 1) x.fillText(n, m + (i + 0.5) * cw, m - 13);
      }
      x.textAlign = 'left';
      U.forEach((u, i) => {
        const X = m + (i % per) * 230,
          Y = d.h * ch + 2 * m + floor(i / per) * 40;
        x.fillStyle = u.hex;
        x.fillRect(X, Y, 28, 28);
        x.strokeStyle = '#444';
        x.lineWidth = 1;
        x.strokeRect(X, Y, 28, 28);
        x.fillStyle = C.onto(u.hex);
        for (const P of C.SIGNS[u.c]) {
          x.beginPath();
          P.forEach((p, k) =>
            k ? x.lineTo(X + 14 + p[0] * 28, Y + 14 + p[1] * 28) : x.moveTo(X + 14 + p[0] * 28, Y + 14 + p[1] * 28),
          );
          x.fill();
        }
        x.fillStyle = '#222';
        x.fillText(`${u.key}  ${u.name}, ${u.n.toLocaleString('en')}`, X + 38, Y + 15);
      });
      return c;
    }
    const blob = (c, t, q) => new Promise(r => c.toBlob(r, t, q));
    async function files(kind) {
      const d = D();
      said = 'Making the file';
      h.dock();
      await new Promise(r => setTimeout(r, 30));
      try {
        let b,
          name =
            { cross: 'cross-stitch', knit: 'knitting', crochet: 'crochet', weave: 'weaving' }[d.craft] + '-pattern';
        if (kind == 'json') b = h.json();
        else if (kind == 'png') b = await blob(poster(d, G, view == 'look'), 'image/png');
        else {
          const c = poster(d, G, true, 900, true),
            j = new Uint8Array(await (await blob(c, 'image/jpeg', 0.9)).arrayBuffer());
          b = new Blob([C.pdf(d, { cover: { jpeg: j, w: c.width, h: c.height } })], { type: 'application/pdf' });
        }
        said = await h.save(`${name}.${kind}`, b);
      } catch (e) {
        console.error(e);
        said = 'That file could not be made. Try a smaller chart.';
      }
      h.dock();
    }
    function portrait(x, W, H, d, square) {
      // how the finished piece looks, on its own ground
      const g = C.compose(d),
        a = C.aspect(d),
        k = (square ? max : min)(W / (d.w * a), H / d.h),
        ch = square ? min(k, 1.6 * min(W / (d.w * a), H / d.h)) : k * 0.92,
        cw = ch * a;
      x.fillStyle = d.cols[0];
      x.fillRect(0, 0, W, H);
      C.draw(x, d, g, { x: (W - d.w * cw) / 2, y: (H - d.h * ch) / 2, cw, ch, look: true, px: 1 });
    }
    const tip = () =>
      h.step == 'make'
        ? follow
          ? ''
          : 'Every square is one stitch.'
        : h.step != 'design'
          ? ''
          : sel
            ? 'Drag to move. The corners delete, copy, size and turn.'
            : {
                pick: D().it.length ? 'Tap a piece to select it.' : '',
                mot: 'Take a motif from the list. It lands in the middle.',
                say: 'Type something and press Add.',
                pic: 'A photo or your knot picture becomes squares.',
                pen: 'Drag over the squares to colour them.',
                rub: 'Rub over squares to clear them.',
              }[tool];
    /* ---------- charts to begin with ---------- */
    const mot = (m, x, y, c, k = 1, o = {}) => {
        const q = M.read(m);
        return { t: 'mot', mot: m, c, k, x: x - ((q.w * k) >> 1), y: y - ((q.h * k) >> 1), ...o };
      },
      X = ['#fbf6e9', '#c8202f', '#1c5b3f', '#d9a441'],
      EX = [
        [
          'Tree to stitch',
          {
            craft: 'cross',
            w: 58,
            h: 66,
            cols: X,
            it: [
              mot('tree', 0, 3, 2, 3),
              mot('star', 0, -24, 3),
              mot('heart', -9, 14, 1),
              mot('heart', 9, 14, 1),
              mot('flake', -20, -17, 1),
              mot('flake', 20, -17, 1),
            ],
          },
        ],
        [
          'Reindeer band',
          {
            craft: 'knit',
            w: 84,
            h: 49,
            round: true,
            cols: ['#f6efe0', '#1d2b4a', '#b3202c'],
            it: [
              mot('diamond', 0, -18, 2, 1, { rep: 'row' }),
              mot('diamond', 0, 18, 2, 1, { rep: 'row' }),
              mot('deer', 0, 0, 1, 1, { rep: 'row', gap: 4 }),
            ],
          },
        ],
        [
          'Nordic star square',
          {
            craft: 'knit',
            w: 61,
            h: 61,
            cols: ['#b3202c', '#fbf4e6'],
            it: [mot('rose', 0, 0, 1, 1, { rep: 'all', gap: 3 })],
          },
        ],
        [
          'Heart coaster',
          { craft: 'crochet', w: 25, h: 25, cols: ['#ffe6ea', '#d23c5f'], it: [mot('heart', 0, 0, 1, 2)] },
        ],
        [
          'Noel banner',
          {
            craft: 'cross',
            w: 72,
            h: 32,
            cols: X,
            it: [mot(M.words('NOEL'), 0, 0, 1, 2), mot('flake', -26, -7, 2, 1), mot('flake', 26, 7, 2, 1)]
              .slice(0, 1)
              .concat([mot('eye', 0, -13, 2, 1, { rep: 'row' }), mot('eye', 0, 13, 2, 1, { rep: 'row' })]),
          },
        ],
        [
          'Elephant row',
          {
            craft: 'cross',
            w: 78,
            h: 33,
            cols: ['#fbf6e9', '#1b2a5e', '#c8202f'],
            it: [
              mot('elephant', 0, 0, 1, 1, { rep: 'row', gap: 5 }),
              mot('stairs', 0, -14, 2, 1, { rep: 'row' }),
              mot('stairs', 0, 14, 2, 1, { rep: 'row' }),
            ],
          },
        ],
        [
          'Herringbone cloth',
          {
            craft: 'weave',
            w: 56,
            h: 48,
            cols: ['#e9d3a5', '#1f3358'],
            it: [mot('herring', 0, 0, 1, 1, { rep: 'all' })],
          },
        ],
        [
          'Snowflake cloth',
          {
            craft: 'weave',
            w: 63,
            h: 57,
            cols: ['#173a63', '#eaf4fb'],
            it: [mot('flake', 0, 0, 1, 1, { rep: 'all' })],
          },
        ],
      ];
    return {
      opts: k => {
        fresh_();
        return STEP[k]();
      },
      tip,
      portrait,
      grips,
      addMotif,
      at: () => tool + (sel ? 1 : 0) + follow,
      enter() {
        said = '';
        if (h.step != 'design') sel = null;
        h.see(view);
      },
      build,
      box() {
        const [x, y] = edge();
        return [x, y, -x, -y];
      },
      tick,
      down,
      move,
      up,
      hover,
      click,
      input,
      key,
      pictures,
      photo,
      fresh,
      poster,
      dressed,
      EX,
      preset: i => C.clean({ ...EX[i][1] }),
      clean: d => C.clean(d),
      get G() {
        return G;
      },
      get sel() {
        return sel;
      },
      get tool() {
        return tool;
      },
      get view() {
        return view;
      },
      get follow() {
        return follow;
      },
      reset() {
        sel = null;
        follow = false;
        tool = D().it && D().it.length ? 'pick' : 'mot';
        view = 'chart';
        said = '';
        had = '';
        of = null;
        h.see(view);
      },
    };
  };
})(typeof globalThis != 'undefined' ? globalThis : this);
