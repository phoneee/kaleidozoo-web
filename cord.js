/* A knot to lay with real cord: how large it becomes with a cord of a given width, how much of each cord it takes,
   what every cord passes over and under on its way, and the drawing in its true size on sheets for the printer. */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    C = node ? require('./chart.js') : root.Chart,
    CO = node ? require('./colour.js') : root.Colour,
    { min, max, ceil, floor, abs, hypot, round } = Math;
  const MANY = 40,
    SHEET = [180, 250],
    LAP = 10,
    PT = 72 / 25.4,
    SHEETS = 36; // the part of a sheet of A4 that is used, in millimetres; neighbours share a strip of LAP
  const tale = L => {
    // [over?, over?, ...] in words
    if (!L.length) return 'crosses nothing';
    const w = o => (o ? 'over' : 'under');
    if (L.length > 2 && L.every((o, i) => !i || o != L[i - 1])) return `${w(L[0])}, then ${w(!L[0])}, in turn`;
    const R = [];
    for (const o of L) R.length && R[R.length - 1][0] == o ? R[R.length - 1][1]++ : R.push([o, 1]);
    return (
      R.length > 24
        ? [...R.slice(0, 24).map(([o, n]) => w(o) + (n > 1 ? ' ' + n : '')), 'and so on as drawn']
        : R.map(([o, n]) => w(o) + (n > 1 ? ' ' + n : ''))
    ).join(', ');
  };
  function tell(pic, plan, mm = 5) {
    // mm: how wide the cord is
    const no = why => ({ ok: false, why });
    if (!plan || !plan.strands.length) return no('Draw a line first. It becomes a cord.');
    const parts = plan.parts || [plan];
    if ((pic.bent && pic.bent.length) || parts.some(p => p.clip || p.knot.dense))
      return no(
        'This weave is cut at the edge, so no cord could hold it. Lines, Knotwork, Square and Spiral can be laid with cord.',
      );
    if (plan.strands.length > MANY)
      return no(`It has ${plan.strands.length} strands. A cord pattern goes up to ${MANY}.`);
    const k = mm / max(...parts.map(p => p.W)),
      b = plan.box,
      size = [(b[2] - b[0]) * k, (b[3] - b[1]) * k],
      sheets = size.map((s, i) => (s <= SHEET[i] ? 1 : ceil((s - LAP) / (SHEET[i] - LAP))));
    let n = 0;
    const list = parts
      .flatMap((p, j) =>
        p.strands.map(s => {
          const P = s.passes.map(q => q.over),
            l = s.len * k;
          return {
            n: ++n,
            color: s.color,
            mm: l,
            cut: ceil((l * 1.1 + 80) / 50) * 50,
            wide: p.W * k,
            open: !!s.open,
            n_: P.length,
            turns: P.length > 2 && P.every((o, i) => !i || o != P[i - 1]),
            way: tale(P),
            top: j > 0 && (plan.over || []).some(o => o[1] == j),
            s,
            p,
          };
        }),
      )
      .map(({ n_, n, ...q }) => ({ ...q, no: n, n: n_ }));
    if (sheets[0] * sheets[1] > SHEETS)
      return no(
        `With a cord of ${mm} mm it would be ${C.cm(size[0] / 10)} by ${C.cm(size[1] / 10)} cm. Take a thinner cord.`,
      );
    return { ok: true, k, mm, size, sheets, list, all: list.reduce((s, q) => s + q.cut, 0) };
  }
  const m_ = v => `${(v / 1000).toFixed(2)} m`,
    pale = (c, f) => {
      const [L, Q, H] = CO.lch(c);
      return CO.hex(L + (1 - L) * f, Q * (1 - f * 0.6), H);
    };
  function lay(p, T, plan, at, view) {
    // the knot on a page: at maps drawing units to points, view is what the page shows, in drawing units
    const k = T.k * PT,
      near = q => q[0] > view[0] && q[0] < view[2] && q[1] > view[1] && q[1] < view[3],
      run = (s, a, z) => {
        const o = [],
          n = max(1, ceil((z - a) / (1.1 / T.k)));
        for (let i = 0; i <= n; i++) o.push(s.track.at(min(s.len, max(0, a + ((z - a) * i) / n))));
        return o;
      },
      stroke = (P, w, c) => {
        let on = null;
        for (let i = 0; i < P.length; i++) {
          const v = near(P[i]) || (i && near(P[i - 1])) || (i < P.length - 1 && near(P[i + 1]));
          if (v) (on || (on = [])).push(at(P[i]));
          if ((!v || i == P.length - 1) && on) {
            if (on.length > 1) p.trace(on, c, w);
            on = null;
          }
        }
      };
    const ink = '#2a2a2a',
      rim = 0.9;
    for (const q of plan.parts || [plan]) {
      const L = T.list.filter(l => l.p == q),
        W = q.W * k,
        gap = max(2.4, 2 * q.G * k),
        all = L.map(l => {
          const P = run(l.s, 0, l.s.len);
          if (!l.open) P.push(P[1]);
          return P;
        });
      if ((plan.over || []).some(o => o[1] == (plan.parts || [plan]).indexOf(q)))
        all.forEach(P => stroke(P, W + gap, '#ffffff'));
      all.forEach(P => stroke(P, W, ink));
      all.forEach((P, i) => stroke(P, W - 2 * rim, pale(L[i].color, 0.55)));
      for (const [w, e, c] of [
        [W + gap, 0, () => '#ffffff'],
        [W, 0.9 / k, () => ink],
        [W - 2 * rim, 1.8 / k, l => pale(l.color, 0.55)],
      ])
        for (const l of L) for (const z of l.s.patches) stroke(run(l.s, z.a - e, z.b + e), w, c(l));
    }
    for (const l of T.list) {
      const [x, y, nx, ny] = l.s.track.way(min(l.s.len * 0.02, 4 / T.k)),
        q = at([x, y]),
        r = min(8, max(4.6, l.wide * PT * 0.42));
      if (!near([x, y])) continue;
      const t = l.s.track.at(min(l.s.len, 4 / T.k + (r + 5) / k)),
        e = at(t),
        a = [e[0] - q[0], e[1] - q[1]],
        h = hypot(...a) || 1,
        u = [a[0] / h, a[1] / h];
      p.fill('#111111');
      p.poly([
        [e[0] + u[0] * 4, e[1] + u[1] * 4],
        [e[0] - u[1] * 3.4, e[1] + u[0] * 3.4],
        [e[0] + u[1] * 3.4, e[1] - u[0] * 3.4],
      ]);
      p.disc(q[0], q[1], r);
      p.fill('#ffffff');
      p.mid(q[0], q[1] + r * 0.4, String(l.no), r * 1.15, true);
    } // where a cord begins, and which way it goes
  }
  function pdf(pic, plan, mm = 5) {
    const T = tell(pic, plan, mm);
    if (!T.ok) throw Error(T.why);
    const { Page, bind, A4, cm, wrap } = C,
      [PW, PH] = A4,
      m = 40,
      pages = [],
      sheet = () => {
        const p = new Page();
        pages.push(p);
        return p;
      },
      b = plan.box,
      [w, h] = T.size.map(v => cm(v / 10)),
      n = T.list.length,
      [nx, ny] = T.sheets,
      tiles = nx * ny;
    let p = sheet(),
      y = 62;
    p.fill('#111111');
    p.text(m, y, 'Cord pattern', 22, true);
    p.text(
      m,
      (y += 20),
      `About ${w} by ${h} cm, laid with cord ${String(mm)} mm wide. ${n} cord${n > 1 ? 's' : ''}, ${m_(T.all)} in all.`,
      11,
    );
    const f = min(240 / (b[2] - b[0]), 230 / (b[3] - b[1])),
      X = m,
      Y = 104,
      S = { ...T, k: f / PT };
    lay(
      p,
      { ...S, list: T.list.map(l => ({ ...l, wide: l.p.W * S.k })) },
      plan,
      q => [X + (q[0] - b[0]) * f, Y + (q[1] - b[1]) * f],
      [-1e9, -1e9, 1e9, 1e9],
    );
    if (tiles > 1) {
      p.pen('#b3202c', 0.7);
      const e = f / T.k;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          const [x0, y0] = corner(T, i, j);
          p.box(X + x0 * e, Y + y0 * e, SHEET[0] * e, SHEET[1] * e);
          p.fill('#b3202c');
          p.text(X + x0 * e + 4, Y + y0 * e + 12, letter(i, j), 9, true);
        }
    }
    const kx = m + 270;
    let ky = 112;
    p.fill('#111111');
    p.text(kx, ky, 'How to lay it', 13, true);
    ky += 18;
    for (const t of [
      `Print it at 100 %, without fitting it to the page.${tiles > 1 ? ` Cut ${tiles} sheets along the frame and tape them together; neighbours overlap by ${LAP} mm.` : ''}`,
      'Pin the drawing to a board of cork or foam and pin the cord on it.',
      'Begin each cord at its number and follow the arrow. Go over and under as drawn.',
      ...(T.list.some(l => !l.open)
        ? ['A cord that closes ends where it began. Sew or glue its two ends together there, underneath another cord.']
        : []),
      'When everything lies well, pull it even little by little and sew the crossings from the back.',
    ]) {
      for (const l of wrap(t, PW - m - kx - 10, 10)) {
        p.text(kx, ky, l, 10);
        ky += 13;
      }
      ky += 5;
    }
    y = max(ky, Y + (b[3] - b[1]) * f) + 30;
    const head = () => {
      p.fill('#111111');
      ['Cord', 'Cut', 'On its way'].forEach((t, i) => p.text(m + [0, 74, 150][i], y, t, 10.5, true));
      y += 8;
      p.pen('#777777', 0.6);
      p.line(m, y, PW - m, y);
      y += 15;
    };
    head();
    for (const l of T.list) {
      const words = wrap(
        `${l.n ? `${l.n} crossing${l.n > 1 ? 's' : ''}: ` : ''}${l.way}${l.open ? '. Two free ends' : ''}${l.top ? '. Lies on top of the others' : ''}`,
        PW - m - (m + 150),
        10,
      );
      if (y + 13 * words.length > PH - 60) {
        p = sheet();
        y = 62;
        head();
      }
      p.fill(l.color);
      p.rect(m, y - 9, 12, 12);
      p.pen('#555555', 0.5);
      p.box(m, y - 9, 12, 12);
      p.fill('#111111');
      p.text(m + 19, y, String(l.no), 10.5, true);
      p.text(m + 74, y, m_(l.cut), 10.5);
      words.forEach((t, i) => p.text(m + 150, y + i * 13, t, 10));
      y += 13 * words.length + 6;
    }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        p = sheet();
        const [x0, y0] = corner(T, i, j),
          ox = (PW - SHEET[0] * PT) / 2,
          oy = 62,
          u = [b[0] + x0 / T.k, b[1] + y0 / T.k],
          e = 14 / T.k;
        p.o.push('q');
        p.clip(ox, oy, SHEET[0] * PT, SHEET[1] * PT);
        lay(p, T, plan, q => [ox + (q[0] - u[0]) * T.k * PT, oy + (q[1] - u[1]) * T.k * PT], [
          u[0] - e,
          u[1] - e,
          u[0] + SHEET[0] / T.k + e,
          u[1] + SHEET[1] / T.k + e,
        ]);
        p.o.push('Q');
        p.f = p.s = null;
        p.fill('#111111');
        p.text(ox, 48, tiles > 1 ? `Sheet ${letter(i, j)}` : 'True size', 13, true);
        if (tiles > 1) {
          p.pen('#b3202c', 0.6);
          p.box(ox, oy, SHEET[0] * PT, SHEET[1] * PT);
        }
        p.pen('#111111', 1.2);
        const r = PW - ox,
          z = 50 * PT;
        p.line(r - z, 47, r, 47);
        p.line(r - z, 43, r - z, 51);
        p.line(r, 43, r, 51);
        p.right(r - z - 8, 50, 'This line is 5 cm long', 9);
      }
    pages.forEach((q, i) => {
      q.fill('#666666');
      q.text(m, PH - 28, 'Made with Curve and Knot Lab', 8);
      q.right(PW - m, PH - 28, `Page ${i + 1} of ${pages.length}`, 8);
    });
    return bind(pages);
  }
  const letter = (i, j) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[j] + (i + 1),
    corner = (T, i, j) =>
      [i, j].map((v, a) =>
        T.sheets[a] > 1
          ? (T.size[a] - ((SHEET[a] - LAP) * T.sheets[a] + LAP)) / 2 + v * (SHEET[a] - LAP)
          : (T.size[a] - SHEET[a]) / 2,
      ); // the knot stands in the middle of its sheets
  const O = { tell, tale, pdf, SHEET, LAP, MANY };
  if (node) module.exports = O;
  else root.Cord = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
