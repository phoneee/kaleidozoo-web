/* Simple tiled WFC with equal weights and periodic boundaries.
   https://github.com/mxgmn/WaveFunctionCollapse */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { PI, cos, sin, floor, round, min, max } = Math;
  // North, east, south, west. Adjacent pairs are joined; for the two
  // solid tiles the drawing can choose either bend after solving.
  const tiles = [
    [1, 1, 2, 2],
    [1, 2, 2, 1],
    [2, 2, 1, 1],
    [2, 1, 1, 2],
    [1, 1, 1, 1],
    [2, 2, 2, 2],
  ];
  const all = (1 << tiles.length) - 1;
  const choices = Array.from({ length: all + 1 }, (_, bits) => tiles.map((_, i) => i).filter(i => bits & (1 << i)));
  const allowed = [0, 1, 2, 3].map(d =>
    choices.map(ids =>
      tiles.reduce((mask, t, i) => (ids.some(j => tiles[j][d] === t[(d + 2) % 4]) ? mask | (1 << i) : mask), 0),
    ),
  );
  function solve(n, seed, pins = [], progress = 100) {
    const count = n * n;
    const near = Array.from({ length: count }, (_, i) => [
      (i + count - n) % count,
      i % n === n - 1 ? i - n + 1 : i + 1,
      (i + n) % count,
      i % n ? i - 1 : i + n - 1,
    ]);
    function pin(board, i, t) {
      if (!(board[i] & (1 << t))) return false;
      board[i] = 1 << t;
      const queue = [i];
      while (queue.length) {
        const a = queue.pop();
        for (let d = 0; d < 4; d++) {
          const b = near[a][d],
            mask = board[b] & allowed[d][board[a]];
          if (!mask) return false;
          if (board[b] !== mask) {
            board[b] = mask;
            queue.push(b);
          }
        }
      }
      return true;
    }
    let state = (seed + 1) | 0;
    const random = limit => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return floor((state / 4294967296) * limit);
    };
    const start = new Uint8Array(count).fill(all);
    for (const [i, t] of pins) if (!pin(start, i, t)) return null;
    const path = [];
    let retries = 0,
      limit = count;
    // Equal weights make the lowest nonzero entropy the shortest list.
    // Keep only successful decisions so scrubbing never shows a dead end.
    function search(board, guide) {
      let best = 7,
        ties = 0,
        cell = -1;
      for (let i = 0; i < count; i++) {
        const size = choices[board[i]].length;
        if (size < 2 || size > best) continue;
        if (size < best) {
          ties = 0;
          best = size;
        }
        if (!random(++ties)) cell = i;
      }
      if (cell < 0) return true;
      const options = choices[board[cell]].slice();
      // On a restart prefer solid bends to spread an already matched colour.
      if (limit > count) {
        for (let i = options.length; i > 1; i--) {
          const j = random(i);
          [options[i - 1], options[j]] = [options[j], options[i - 1]];
        }
        options.sort((a, b) => (b > 3) - (a > 3));
      }
      while (options.length && (guide || retries < limit)) {
        const t = guide ? guide[cell] : options.splice(limit > count ? 0 : random(options.length), 1)[0],
          next = board.slice();
        path.push(next);
        if (pin(next, cell, t) && search(next, guide)) return true;
        path.pop();
        retries++;
        if (guide) break;
      }
      return false;
    }
    // Cap speculative work. A field of disjoint four-bend loops supplies
    // a valid continuation after restarting from the original lock.
    let solved = search(start);
    if (!solved) {
      limit = 2 * count;
      solved = search(start);
    }
    if (!solved) {
      const guide = new Uint8Array(count).fill(5);
      function loop(i) {
        const cells = [i, near[i][0], near[near[i][0]][1], near[i][1]];
        if (cells.every(c => guide[c] === 5)) cells.forEach((c, j) => (guide[c] = [0, 3, 2, 1][j]));
      }
      for (const [i, t] of pins) loop(t === 1 ? near[i][3] : i);
      for (let j = 0; j < count; j++) loop(random(count));
      if (!search(start, guide)) return null;
    }
    const steps = floor((progress * path.length) / 100);
    return { guided: !solved, board: steps ? path[steps - 1] : start, steps, total: path.length, retries };
  }
  function gen(q, R) {
    const p = q.p,
      n = round(p.grid),
      mid = floor(n / 2),
      lock = mid * n + mid;
    const { board, steps, total } = solve(
      n,
      q.seed,
      p.lock === 'free' ? [] : [[lock, p.lock === 'left' ? 1 : 0]],
      p.progress,
    );
    const [a, b, c, d] = R.box,
      unit = max(min(c - a, d - b), max(c - a, d - b) / 6) / n;
    let x0 = (a + c) / 2 - (unit * n) / 2,
      y0 = (b + d) / 2 - (unit * n) / 2;
    if (!R.page) {
      // Put the pinned tile on the ink, even in a hollow word.
      let best = -Infinity;
      for (let i = 0; i < R.D.length; i++) {
        const x = R.x0 + (i % R.w) * R.step,
          y = R.y0 + floor(i / R.w) * R.step;
        const score = R.D[i] - 0.035 * Math.hypot(x - (a + c) / 2, y - (b + d) / 2);
        if (R.D[i] > 0 && score > best) {
          best = score;
          x0 = x - (mid + 0.5) * unit;
          y0 = y - (mid + 0.5) * unit;
        }
      }
    }
    const items = [],
      rule = [];
    function dot(x, y, r, c) {
      items.push({
        L: [
          [x, y],
          [x + 0.001 * unit, y],
        ],
        w: 2 * r,
        c,
      });
    }
    function arc(x, y, j, ink) {
      const u = j === 0 || j === 3 ? 1 : -1,
        v = j < 2 ? 1 : -1;
      const point = (t, r) => [x + u * unit * r * cos(t), y + v * unit * r * sin(t)];
      function line(r, w, c) {
        const L = Array.from({ length: 25 }, (_, i) => point((PI * i) / 48, r));
        items.push({ L, w: w * unit, c });
      }
      const w = p.width / 100;
      line(0.5, w, ink);
      if (q.k === 'silk') {
        line(0.5, w * 0.52, 0);
        line(0.5, w * 0.2, ink === 1 ? 4 : 3);
      } else if (q.k === 'bloom') {
        for (const sign of [-1, 1]) {
          const petal = Array.from({ length: 24 }, (_, i) => {
            const t = (i * PI) / 12;
            return point(PI / 4 + 0.36 * cos(t), 0.5 + sign * (w * 0.27 + 0.043 * (1 - cos(2 * t))) + 0.033 * sin(t));
          });
          items.push({ P: [petal], c: ink === 1 ? 3 : 4 });
        }
        dot(...point(PI / 4, 0.5), unit * 0.074, ink === 1 ? 4 : 1);
      } else {
        for (let i = 1; i < 8; i++)
          dot(...point((PI * i) / 16, 0.5), unit * w * (i === 4 ? 0.31 : 0.15), i === 4 ? 3 : 0);
      }
    }
    for (let row = floor((b - y0) / unit + 1e-8); row < Math.ceil((d - y0) / unit - 1e-8); row++)
      for (let col = floor((a - x0) / unit + 1e-8); col < Math.ceil((c - x0) / unit - 1e-8); col++) {
        const x = x0 + col * unit,
          y = y0 + row * unit,
          index = (((row % n) + n) % n) * n + (((col % n) + n) % n);
        if (
          !R.page &&
          R.d(x + unit / 2, y + unit / 2) < -unit &&
          x + unit / 2 >= a &&
          x + unit / 2 < c &&
          y + unit / 2 >= b &&
          y + unit / 2 < d
        )
          continue;
        const ids = choices[board[index]];
        rule.push({
          L: [
            [x, y],
            [x + unit, y],
            [x + unit, y + unit],
            [x, y + unit],
          ],
          closed: true,
        });
        if (index === lock && p.lock !== 'free') rule.push({ dot: [x + unit / 2, y + unit / 2] });
        if (ids.length > 1) {
          ids.forEach(t =>
            dot(x + unit * (0.5 + ((t % 3) - 1) * 0.21), y + unit * (t < 3 ? 0.395 : 0.605), 0.073 * unit, tiles[t][0]),
          );
          continue;
        }
        const id = ids[0],
          t = tiles[id];
        // Same-colour edges allow either pairing. Vary it per cell, including
        // its periodic copies, without changing any neighbouring colour.
        const right = id < 4 ? id % 2 === 0 : Math.imul((index + q.seed) ** 2, 0x9e3779b9) > 0;
        arc(x + (right ? unit : 0), y, right ? 1 : 0, t[0]);
        arc(x + (right ? 0 : unit), y + unit, right ? 3 : 2, t[2]);
        if (q.k !== 'bloom') dot(x + unit / 2, y + unit / 2, 0.048 * unit, 4);
      }
    const options = Array.from(board, m => choices[m].length);
    return {
      layers: [{ items }],
      clip: true,
      rule,
      ruleName: 'tile edges',
      facts: [
        ['Choices made', steps + ' of ' + total],
        ['Tiles decided', options.filter(k => k === 1).length + ' of ' + n * n],
        ['Options above centre', String(options[lock - n])],
      ],
    };
  }
  const idea = {
    id: 'arcade',
    name: 'Arc puzzle',
    born: 'Lock a bend and let colour travel through a maze.',
    by: 'Kaleidozoo',
    colours: 'Midnight',
    dice: true,
    source: 'Truchet tiles and Maxim Gumin’s Wave Function Collapse · https://github.com/mxgmn/WaveFunctionCollapse',
    kinds: [
      ['silk', 'Silk paths'],
      ['bloom', 'Petal turns'],
      ['beads', 'Beaded loops'],
    ],
    knobs: [
      {
        k: 'lock',
        label: 'Centre bend',
        list: [
          ['free', 'Free'],
          ['left', 'Left'],
          ['right', 'Right'],
        ],
        d: 'left',
      },
      { k: 'progress', label: 'Choices made', a: 0, b: 100, step: 1, d: 100, unit: '%' },
      { k: 'grid', label: 'Tiles across', a: 5, b: 17, step: 2, d: 9 },
    ],
    more: [{ k: 'width', label: 'Band width', a: 10, b: 30, d: 22, step: 1, shown: true }],
    parts: { solve, tiles, choices },
    gen,
    how: () => [
      'Set Choices made to zero. Each dot stands for one possible edge colouring. Lock the centre. Which neighbours lose dots?',
      'Each bend joins two edges of the same colour. Pick a square with the fewest choices, try a tile and rule out mismatches. If stuck, go back and try another.',
      'The top joins the bottom and the left joins the right. Follow one colour. Can you find two separate loops?',
    ],
  };
  if (node) module.exports = idea;
  else (root.ZooIdeas = root.ZooIdeas || []).push(idea);
})(typeof globalThis !== 'undefined' ? globalThis : this);
