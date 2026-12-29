/* Idea: a basket on a ball, a ring or a vase, and cords that are knotted in space.
   Source: the Weave and Knots tools of Kaleidozoo's first studio, with the same engine (src/studio/instruments.js, surface.js). */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports,
    need = (f, n) => (node ? require('../../studio/' + f) : root[n]);
  const I = need('instruments.js', 'Instruments').INS,
    SF = need('surface.js', 'Surface'),
    P3 = need('paint.js', 'Paint'),
    LD = node ? require('../lead.js') : root.Lead;
  const { min, max, hypot, PI } = Math,
    TAU = 2 * PI,
    RAD = PI / 180,
    R0 = 290;
  const EYE = {
      ball: SF.mul(SF.move(1, 0.5, 0.9), SF.spin(1, 0.3)),
      ring: SF.move(1, 0.9, TAU / 4),
      vase: SF.move(1, 0.3, -TAU / 4),
      two: SF.move(1, 0.45, 1.9),
      pipe: SF.move(1, 0.45, 1.9),
      knot: SF.move(1, 0.42, 1.1),
      cable: SF.move(1, 0.42, 1.1),
    },
    num = (k, label, a, b, step, d, unit = '') => ({ k, label, a, b, step, d, unit }),
    ck = (k, label, d) => ({ k, label, d, ck: 1 });
  const gaps = num('gaps', 'Openings', 0, 100, 1, 0, '%'),
    fine = num('fine', 'Finer', 0, 2, 1, 0),
    solid = d => ck('solid', 'Solid inside', d),
    single = ck('single', 'Join it all into one strand', false);
  const what = (k, p, seed, quick) => {
    const w = { gaps: p.gaps, seed, single: p.single, solid: p.solid, fine: p.fine, band: false };
    return {
      disc: () => ['weave', { ...w, geo: 'hyp', p: p.sides, q: p.meet, size: quick ? 260 : 700, band: true }],
      ball: () => ['weave', { ...w, geo: 'ball', ball: p.net, cut: p.cut }],
      ring: () => ['weave', { ...w, geo: 'torus', a: p.along, b: p.across }],
      vase: () => ['weave', { ...w, geo: 'model', model: 'vase' }],
      two: () => ['weave', { ...w, geo: 'model', model: 'eight' }],
      pipe: () => ['weave', { ...w, geo: 'model', model: 'pipe' }],
      knot: () => ['knots', { kind: 'torus', view: 'space', tp: p.around, tq: p.through }],
      cable: () => ['knots', { kind: 'cable', view: 'space', bp: 2, bq: 3, cm: p.ply, ck: p.twist }],
    }[k]();
  };
  const FAR = 1.2,
    around = v => ((((v + 180) % 360) + 360) % 360) - 180,
    // on an endless sheet, to tip is to travel
    sheet = (a, p) => SF.mul(SF.spin(-1, a), SF.mul(SF.move(-1, p.tip * RAD * FAR, 0), SF.spin(-1, (p.lay || 0) * RAD)));
  const idea = {
    id: 'round',
    name: 'Woven things',
    born: 'Baskets on balls and rings, and knots in space',
    by: 'Kaleidozoo',
    source: 'the first studio of this page',
    colours: 'Midnight',
    near: 'braid',
    dice: true,
    ribbon: true,
    apart: true,
    live: 'Turn all the way round',
    grip: q => (q.k == 'disc' ? 'Drag to travel over it.' : 'Drag to turn it.'),
    // where the view is after a hand has moved by dx, dy from the view p
    drag(q, p, dx, dy) {
      if (q.k != 'disc')
        return { spin: around(p.spin + dx / R0 / RAD), tip: max(-90, min(90, p.tip + dy / R0 / RAD)) };
      const M = SF.mul(SF.move(-1, (2 * hypot(dx, dy)) / R0, Math.atan2(dy, dx)), sheet(p.spin * RAD, p)),
        far = Math.acosh(max(1, M[2][2])),
        a = Math.atan2(M[1][2], M[0][2]),
        N = SF.mul(SF.move(-1, -far, 0), SF.mul(SF.spin(-1, -a), M));
      return { spin: a / RAD, tip: min(90, far / FAR / RAD), lay: Math.atan2(N[1][0], N[0][0]) / RAD };
    },
    kinds: [
      ['ball', 'Ball'],
      ['ring', 'Ring'],
      ['disc', 'Endless disc'],
      ['vase', 'Vase'],
      ['two', 'Two holes'],
      ['pipe', 'Knotted pipe'],
      ['knot', 'Knot in space'],
      ['cable', 'Cable'],
    ],
    knobs: [num('spin', 'Turn it', -180, 180, 1, 0, '°'), num('tip', 'Tip it', -90, 90, 1, 0, '°')],
    extra: {
      ball: [
        {
          k: 'net',
          label: 'Made from',
          d: '3,5',
          list: [
            ['3,3', '4 triangles'],
            ['4,3', '6 squares'],
            ['3,4', '8 triangles'],
            ['5,3', '12 pentagons'],
            ['3,5', '20 triangles'],
          ],
        },
        { ...fine, d: 1 },
        gaps,
        ck('cut', 'Cut the corners off', false),
        single,
        solid(true),
      ],
      ring: [num('along', 'Tiles round the ring', 3, 40, 1, 24), num('across', 'Tiles round the tube', 3, 20, 1, 9), gaps, single, solid(false)],
      disc: [num('sides', 'Sides of a tile', 3, 8, 1, 4), num('meet', 'Tiles at a corner', 3, 8, 1, 5), num('lay', 'Turn the tiles', -180, 180, 1, 0, '°'), gaps, single],
      vase: [fine, gaps, single, solid(false)],
      two: [{ ...fine, d: 1 }, gaps, single, solid(true)],
      pipe: [fine, gaps, single, solid(true)],
      knot: [num('around', 'Times round the ring', 2, 9, 1, 3), num('through', 'Times round the tube', 2, 13, 1, 7)],
      cable: [num('ply', 'Strands in the cable', 2, 6, 1, 3), num('twist', 'Twist', -12, 12, 1, 5)],
    },
    gen(q, R, look) {
      const [tool, d] = what(q.k, q.p, q.seed, look.quick),
        I_ = I[tool],
        s = I_.build(I_.clean({ ...I_.fresh(), ...d })),
        flat = s.kind == 'disc',
        st = look.st.hollow ? { ...look.st, colors: [look.st.hollow], ink: look.flat[0] } : look.st,
        a = q.p.spin * RAD + (look.t || 0) * TAU,
        b = q.p.tip * RAD,
        M = flat
          ? sheet(a, q.p)
          : SF.mul(SF.move(1, b, TAU / 4), SF.mul(SF.move(1, a, 0), EYE[q.k]));
      let r = R0,
        art;
      if (flat) {
        const P = P3.sheet(s.strands, M, { k: -1, R: R0, unit: s.unit, st, px: 2, least: 2 });
        art = {
          paint: (c, u) => P3.paintBands(c, P, u < 1 ? P3.spread(P, u, true) : null, hypot(c.getTransform().a, c.getTransform().b)),
          svg: ground => P3.svgBands(P, ground),
        };
      } else {
        const P = P3.space(s.strands, { ball: s.ball, unit: s.unit, lift: s.lift, solid: s.solid, faces: s.faces, keep: true });
        r = max(0.2, ...s.strands.flatMap(z => z.pts.map(p => hypot(p[0], p[1], p[2])))) * R0 * 1.07 + R0 * s.unit * st.w * 0.6;
        art = {
          paint: (c, u) => P3.paintSpace(c, P3.view(P, M, st, R0, u < 1 ? P3.spread(P, u, true) : null, { bg: st.bg })),
          svg: ground => P3.svgSpace(P3.view(P, M, st, R0, null, { bg: ground || st.bg }), ground),
        };
      }
      const box = R.box,
        at = R.page
          ? [[(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, (min(box[2] - box[0], box[3] - box[1]) * 0.475) / r]]
          : LD.circles(R, 0.24).map(([x, y, d]) => [x, y, d / r]);
      return {
        layers: [{ art, at }],
        clip: false,
        rule: [],
        facts: [['Strands', String(s.count[0])], ...(s.count[1] ? [['Crossings', String(s.count[1])]] : [])],
      };
    },
    how: q =>
      ({
        disc: [
          'Around every corner stand more tiles than a flat sheet has room for, so the tiles must look smaller and smaller towards the edge. In their own world they are all the same size.',
          'Every side of a tile carries one crossing. Drag it to travel over the sheet.',
        ],
        knot: ['Wind a cord round a ring, and through its middle. If the two numbers share no factor, it is one closed cord.'],
        cable: ['A few cords lie side by side along a knot and twist round each other. The twist decides how many closed cords there are.'],
      })[q.k] || [
        'Cover the thing with tiles. Every side of a tile carries one crossing, and the strands go over, under, over, all the way round.',
        'It works on any closed surface, however many holes it has.',
      ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
