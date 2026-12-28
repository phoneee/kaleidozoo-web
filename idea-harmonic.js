/* Damped pendulums and finite sums of circular motions.
   https://mathworld.wolfram.com/Harmonograph.html
   https://www.jezzamon.com/fourier/ */
(function (root) {
  'use strict';
  const node = typeof module != 'undefined' && module.exports;
  const G = node ? require('../region.js') : root.Region;
  const { cos, sin, PI, ceil, floor, max, min, round } = Math,
    TAU = 2 * PI;
  const knob = (k, label, a, b, d, step = 1, unit = '') => ({ k, label, a, b, d, step, unit });
  const motion = (k, drift, drag) => [
    knob(k + 'Drift', 'Drift', -0.12, 0.12, drift, 0.01),
    knob(k + 'Drag', 'Damping', 0, 6, drag, 0.1, '%'),
  ];
  // One unit of time is a complete turn of the reference oscillator.
  // lean: how far one of the motions has slipped behind the other, in turns. A whole turn is back at the start.
  function score(q, lean = 0) {
    const { k, p } = q,
      drift = round(100 * p[k + 'Drift']) / 100,
      retention = 1 - p[k + 'Drag'] / 100;
    let point, frequency, acceleration;
    if (k === 'swing') {
      const a = round(p.across),
        b = round(p.down) + drift,
        phase = (p.phase * PI) / 180 + TAU * lean,
        amount = p.third / 100;
      const wave = t => (sin(t) + amount * sin(3 * t)) / (1 + amount);
      point = t => [wave(a * t + phase), wave(b * t)];
      frequency = max(a, b) * (amount ? 3 : 1);
      acceleration = (Math.hypot(a * a, b * b) * (1 + 9 * amount)) / (1 + amount);
    } else if (k === 'orbit') {
      const b = 1 - round(p.tips) + drift,
        arm = p.arm / 100;
      point = t => [(cos(t) + arm * cos(b * t + TAU * lean)) / (1 + arm), (sin(t) + arm * sin(b * t + TAU * lean)) / (1 + arm)];
      frequency = round(p.tips);
      acceleration = (1 + arm * b * b) / (1 + arm);
    } else {
      const m = round(p.terms),
        b = round(p.petals) + drift;
      point = t => {
        let r = 0.69;
        for (let i = 1; i < 2 * m; i += 2) r += (0.29 * sin(i * b * t + TAU * lean * i)) / i;
        return [r * cos(t), r * sin(t)];
      };
      frequency = (2 * m - 1) * ceil(b) + 1;
      // A radial sine on a rotating arm contributes frequencies ib ± 1.
      acceleration = 0.69;
      for (let i = 1; i < 2 * m; i += 2) acceleration += (0.29 * ((i * b) ** 2 + 1)) / i;
    }
    // Hundredths are exact slider ticks. Report phase, not closure:
    // a damped pen is closer to the centre even when the phases repeat.
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const phasePeriod = 100 / gcd(100, Math.abs(round(100 * drift)));
    return {
      frequency,
      acceleration,
      retention,
      phasePeriod,
      at(time) {
        const [x, y] = point(TAU * time),
          scale = retention ** time;
        return [x * scale, y * scale];
      },
    };
  }
  function generate(q, R, look) {
    const [x0, y0, x1, y1] = R.box,
      w = x1 - x0,
      h = y1 - y0;
    const { at, frequency, acceleration, retention, phasePeriod } = score(q, look?.t || 0),
      turns = round(q.p.turns);
    const cx = R.page ? (x0 + x1) / 2 : 0,
      cy = R.page ? (y0 + y1) / 2 : 0;
    const radius = R.page ? min(w, h) * 0.46 : max(G.girth(R) * 1.4, max(w, h) / 9);
    // A chord deviates by at most max |p″| / (8 steps²). Allow for decay
    // and keep the error near 0.1 page units even at a tight reversal.
    const speed = TAU * Math.sqrt(acceleration) - Math.log(retention);
    const steps = max(240, ceil(12 * frequency), ceil(speed * Math.sqrt(radius / 0.8)));
    const items = [],
      rule = [];
    let previous;
    for (let j = 0; j < turns; j++) {
      const L = [];
      for (let i = 0; i <= steps; i++) {
        if (i === 0 && previous) {
          L.push(previous);
          continue;
        }
        const [x, y] = at(j + i / steps);
        L.push([cx + radius * x, cy + radius * y]);
      }
      previous = L[steps];
      items.push({ L, w: q.p.width * (R.page ? 1 : 0.64), c: 1 + floor((4 * j) / turns) });
      if (R.page && j === 0) rule.push({ L }, { dot: L[0] }, { dot: previous });
    }
    // Reuse the same paths for all cells in a mask, including SVG output.
    const layer = R.page ? { items } : { items, a: [radius * 1.44, 0], b: [radius * 0.72, radius * 1.24] };
    return {
      layers: [layer],
      clip: true,
      rule,
      ruleName: 'the first pass',
      facts: [
        ['Passes', String(turns)],
        ['Phase resets', phasePeriod === 1 ? 'Each pass' : 'Every ' + phasePeriod + ' passes'],
        ['End scale', round(100 * retention ** turns) + '%'],
      ],
    };
  }
  const idea = {
    id: 'harmonic',
    name: 'Harmonic ink',
    born: 'Mix swinging pens and spinning circles.',
    by: 'Kaleidozoo',
    source: 'Harmonograph · https://mathworld.wolfram.com/Harmonograph.html',
    colours: 'Midnight',
    kinds: [
      ['swing', 'Pendulums'],
      ['orbit', 'Orbit lace'],
      ['bloom', 'Fourier bloom'],
    ],
    knobs: [knob('across', 'Across', 1, 8, 2), knob('down', 'Down', 1, 8, 3), ...motion('swing', 0.01, 2)],
    range: {
      orbit: [
        knob('tips', 'Tips', 3, 13, 7),
        knob('arm', 'Second arm', 8, 95, 55, 1, '%'),
        ...motion('orbit', 0.08, 1.5),
      ],
      bloom: [knob('petals', 'Petals', 2, 10, 6), knob('terms', 'Odd waves', 1, 6, 3), ...motion('bloom', 0.05, 2.4)],
    },
    extra: { swing: [knob('phase', 'Start angle', 0, 180, 40, 1, '°'), knob('third', 'Third wave', 0, 40, 0, 1, '%')] },
    more: [{ ...knob('turns', 'Passes', 1, 24, 16), shown: true }, knob('width', 'Pen width', 0.6, 3, 1.5, 0.1)],
    parts: { score },
    live: 'Let the pens slip',
    gen: generate,
    how(q) {
      return [
        q.k === 'swing'
          ? 'One swing moves the pen across, the other moves it down. Try 2 and 3 with Drift and Damping at zero. Then set Drift to 0.01.'
          : q.k === 'orbit'
            ? 'A small arm turns backwards as the first arm swings around. Where do the loops open when you shorten the second arm?'
            : 'A wave changes the radius of a circle. Add waves at 3, 5 and 7 times the speed. Each is smaller. Watch the edges of the petals.',
        'Drift adds part of a cycle per pass. Damping shrinks the drawing by a percentage each pass. Set both to zero. Why do the colours overlap?',
      ];
    },
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis != 'undefined' ? globalThis : this);
