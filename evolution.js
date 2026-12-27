/* Interactive selection, inspired by Karl Sims, Genetic Images (1993).
   The six starting drawings use the zoo's own patterns. Offspring remain normal drawings. */
(function (root) {
  'use strict';
  const starts = [
    [
      'classic',
      'yam',
      112,
      'cloth',
      'Four petals',
      'A quarter turn repeats the flower. Look for a smaller flower in the gap.',
    ],
    [
      'wall',
      'p6m',
      190,
      'paper',
      'Mirror garden',
      'Six turns of 60° make a full turn. Look for the mirror lines between leaves.',
    ],
    [
      'classic',
      'waves',
      102,
      'poster',
      'Overlapping waves',
      'Look for staggered rows. The spaces between the arcs become another pattern.',
    ],
    [
      'star',
      'star8',
      39,
      'greeting',
      'Eight points',
      'Count the points. Eight equal angles around a centre give 360° ÷ 8 = 45°.',
    ],
    [
      'grid',
      'lotus',
      9,
      'stitch',
      'Lotus grid',
      'One square is a stitch. Following the same row of squares repeats the flower.',
    ],
    [
      'classic',
      'hemp',
      120,
      'strip',
      'Hemp leaves',
      'Look for triangles that join into larger hexagons. Try tracing both at once.',
    ],
  ];
  const waves = q => q.f === 'classic' && q.k === 'waves';
  function wrap(s, title, lesson) {
    // Each wave is built from overlapping discs. Fitting them separately hides the bands.
    if (s.b && (waves(s.a) || waves(s.b))) s = { ...s, lead: 'cut' };
    else if (s.lead === 'cut') {
      s = { ...s };
      delete s.lead;
    }
    return { s, title, lesson };
  }
  function initial(fresh, projects) {
    return starts.map(([f, k, size, pal, title, lesson]) => {
      const colors = projects.recipes.find(r => r.id === pal).colors;
      const s = projects.create(fresh(f, k), { colors, size, shape: { t: 'page', r: '1:1' } });
      return wrap(s, title, lesson);
    });
  }
  function name(q) {
    return starts.find(([f, k]) => q.f === f && q.k === k)[4];
  }
  function breed(A, parents, round, lock, strength) {
    const [x, y] = parents,
      base = x.s,
      other = y?.s,
      a = base.a;
    const size = A.knobsOf(a).find(n => n.k === 'size');
    const scaled = factor => {
      const raw = Math.round((a.p.size * factor - size.a) / size.step) * size.step + size.a;
      return Math.max(size.a, Math.min(size.b, raw));
    };
    const out = [];
    for (const factor of [1 - strength, 1 + strength]) {
      const n = scaled(factor);
      if (n === a.p.size) continue;
      out.push(
        wrap(
          { ...base, a: { ...a, p: { ...a.p, size: n } } },
          n < a.p.size ? 'Finer rhythm' : 'Bolder rhythm',
          name(a) +
            ' size ' +
            a.p.size +
            ' → ' +
            n +
            '. ' +
            (n < a.p.size
              ? 'Smaller units usually fit more repeats across the same width.'
              : 'Larger units usually leave room for fewer repeats.'),
        ),
      );
    }
    const mix = base.col.mix;
    if (!lock) {
      const borrowed = other && JSON.stringify(other.col) !== JSON.stringify(base.col);
      const col = borrowed ? other.col : { ...base.col, mix: [...mix.slice(1), mix[0]] };
      out.push(
        wrap(
          { ...base, col },
          borrowed ? 'Borrow B’s colours' : 'Rotate colours',
          borrowed
            ? 'Keep the geometry of A. Apply the palette of B and watch the spaces change.'
            : 'Move the first ink to the end. The shapes stay in place while their colours change.',
        ),
      );
    }
    // Each drawing has at most two parts. Prefer a different motif from the second parent.
    const donor = [other?.a, other?.b, base.b].find(q => q && JSON.stringify(q) !== JSON.stringify(a));
    const b = donor || { ...a, p: { ...a.p, size: scaled(a.p.size > (size.a + size.b) / 2 ? 0.6 : 1.65) } };
    const source = donor && other && (donor === other.a || donor === other.b) ? 'B' : 'A';
    const pair = 'A · ' + name(a) + ' (' + a.p.size + ') + ' + source + ' · ' + name(b) + ' (' + b.p.size + '). ';
    const turn = [45, 0, 30, 60, 90, 15][(round - 1) % 6];
    const side = [0.5, 0.35, 0.65][(round - 1) % 3];
    const layout = (how, share, angle, title, lesson) =>
      out.push(wrap({ ...base, b, how, turn: angle, share }, title, pair + lesson));
    layout(
      'halves',
      0.5,
      turn,
      'Cut in two',
      'Turn a vertical cut by ' + turn + '°. It still halves the area because it passes through the centre.',
    );
    layout(
      'border',
      side * 0.6,
      0,
      'Frame the centre',
      'Points near the edge take the second pattern. The frame is ' +
        Math.round(300 * (0.12 + 0.7 * side * 0.6)) +
        ' units thick on a 600-unit square (rounded).',
    );
    layout(
      'patches',
      side,
      turn,
      'Checkerboard',
      'Rotate the grid by ' +
        turn +
        '°. Add row and column numbers. Even sums get the first motif, odd sums the second.',
    );
    layout(
      'patches',
      0.8,
      (turn + 45) % 180,
      'Smaller checks',
      'Each square is 220 − 150 × 0.8 = 100 units across. Turn the grid and watch the corners.',
    );
    layout(
      'halves',
      0.32,
      (turn + 90) % 180,
      'Off centre',
      'Move the dividing line away from the centre. Which pattern draws your eye now?',
    );
    return out;
  }
  const strengths = [0.15, 0.35, 0.6, 0.85];
  // A cut has no effect on a single motif. Border orientation has no effect either.
  const boundary = s => s.b && [s.how, s.share, s.how === 'border' ? 0 : s.turn].join('/');
  function key(s) {
    return JSON.stringify([s.a, s.b || null, s.col, boundary(s)]);
  }
  function candidates(A, parents, round, options) {
    const { strength, palette, size, motifs, split } = options;
    const base = parents[0].s;
    const pool = breed(A, parents, round, palette, strength);
    const sameMotif = (q, r) => q?.f === r?.f && q?.k === r?.k;
    const seen = new Set(parents.map(v => key(v.s)));
    // For wider jumps, put a new composition and the scale trials on the same page.
    if (strength >= 0.6) {
      const surprise = pool.pop();
      pool.unshift(surprise);
    }
    if (base.b && parents[1] && !motifs) {
      const donor = parents[1].s.a;
      pool.unshift(
        wrap(
          { ...base, b: donor },
          'Keep the cut',
          'Keep A’s boundary and first motif. Fill the second region with ' +
            name(donor) +
            ' from B at size ' +
            donor.p.size +
            '.',
        ),
      );
    }
    if (base.b && !split) {
      // Moving a boundary can preserve both motifs even when B offers a different one.
      const layout = pool.find(v => v.s.b && v.s.how !== base.how);
      if (layout)
        pool.push(
          wrap(
            { ...base, how: layout.s.how, share: layout.s.share, turn: layout.s.turn },
            'Move the boundary',
            'Keep both motifs from A. Change the split from ' + base.how + ' to ' + layout.s.how + '.',
          ),
        );
    }
    if (!palette) {
      for (let i = 1; i < base.col.mix.length; i++) {
        const mix = base.col.mix;
        pool.push(
          wrap(
            { ...base, col: { ...base.col, mix: [...mix.slice(i), ...mix.slice(0, i)] } },
            'Shift inks by ' + i,
            'Move the first ' + i + (i === 1 ? ' ink' : ' inks') + ' to the end. The ground stays fixed.',
          ),
        );
      }
    }
    // The first frame widths recur by round five. Append trials so saved indices stay stable.
    if (round >= 5 && !split && (!motifs || base.b)) {
      const b = base.b || pool.find(v => v.s.b).s.b;
      const add = (how, share, turn, title, lesson) => pool.push(wrap({ ...base, b, how, share, turn }, title, lesson));
      // 37 and 180 are coprime. A centre line explores 180 orientations before repeating.
      const angle = (37 * round) % 180;
      const frame = (13 + ((17 * round) % 70)) / 100;
      add(
        'halves',
        0.5,
        angle,
        'Turn the cut',
        'Turn the dividing line ' + angle + '° from vertical. Both sides still have equal area.',
      );
      add(
        'patches',
        0.6,
        angle,
        'Tilt the grid',
        'Turn the grid ' + angle + '°. The squares still measure 220 − 150 × 0.6 = 130 units.',
      );
      add(
        'border',
        frame,
        0,
        'Resize frame',
        'The frame is about ' +
          Math.round(300 * (0.12 + 0.7 * frame)) +
          ' units wide. How much room is left in the centre?',
      );
      add(
        'halves',
        0.68,
        (angle + 90) % 180,
        'More of first',
        'Slide the cut past the centre. The first motif now covers more than half the page.',
      );
      add(
        'patches',
        0.28,
        (angle + 45) % 180,
        'Wide checks',
        'A side measures 220 − 150 × 0.28 = 178 units. Count how many squares fit across the page.',
      );
      add(
        'patches',
        0.88,
        (angle + 90) % 180,
        'Fine checks',
        'A side measures 220 − 150 × 0.88 = 88 units. Look for matching tiles along a diagonal.',
      );
      add(
        'halves',
        0.36,
        (angle + 45) % 180,
        'More of second',
        'Shift the line towards the first motif. The second motif now takes more than half the page.',
      );
    }
    return pool.filter(({ s }) => {
      if (size && s.a.p.size !== base.a.p.size) return false;
      if (motifs && !sameMotif(s.b, base.b)) return false;
      if (split && (!!s.b !== !!base.b || s.how !== base.how || s.turn !== base.turn || s.share !== base.share))
        return false;
      const id = key(s);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  // Rank the display indices only. Saved ids always address the original candidate pool.
  function history(tree, current) {
    const visited = new Set(),
      cuts = new Set();
    for (let node = tree[current]; node; node = tree[node.prev]) {
      for (const { s } of node.items) {
        visited.add(key(s));
        if (s.b) cuts.add(boundary(s));
      }
    }
    return { visited, cuts };
  }
  function familiarOnly(tree, node) {
    if (!node.round) return false;
    const { visited } = history(tree, node.prev);
    return node.items.every(v => visited.has(key(v.s)));
  }
  function order(pool, tree, current) {
    const { visited, cuts } = history(tree, current);
    const fresh = [],
      familiar = [];
    pool.forEach(({ s }, i) => (visited.has(key(s)) ? familiar : fresh).push(i));
    // Reserve one place for a new boundary when only colours and scales are changing.
    const at = fresh.findIndex(i => pool[i].s.b && !cuts.has(boundary(pool[i].s)));
    if (at >= 6) fresh.splice(5, 0, fresh.splice(at, 1)[0]);
    return fresh.concat(familiar);
  }
  const sameSettings = (a, b) => ['strength', 'palette', 'size', 'motifs', 'split'].every(k => a[k] === b[k]);
  function branch(tree, prev, parents, settings) {
    return tree.find(
      n =>
        n.prev === prev &&
        n.parents.length === parents.length &&
        n.parents.every((id, i) => id === parents[i]) &&
        sameSettings(n.settings, settings),
    );
  }
  function readSettings(value) {
    if (!strengths.includes(value?.strength)) throw Error('Invalid change range');
    const settings = { strength: value.strength };
    for (const k of ['palette', 'size', 'motifs', 'split']) {
      if (typeof value[k] !== 'boolean') throw Error('Invalid lock');
      settings[k] = value[k];
    }
    return settings;
  }

  // Store only choices among our own recipes. Rebuild titles, lessons and art locally.
  function restore(A, roots, data) {
    const bad = () => {
      throw Error('Invalid evolution tree');
    };
    if (data?.version !== 1 || !Array.isArray(data.nodes) || !data.nodes.length) bad();
    const tree = [];
    function indices(values, length, limit) {
      if (
        !Array.isArray(values) ||
        values.length > limit ||
        new Set(values).size !== values.length ||
        !values.every(i => Number.isInteger(i) && i >= 0 && i < length)
      )
        bad();
      return values.slice();
    }
    for (const v of data.nodes) {
      let node;
      if (!tree.length) node = { items: roots, round: 0 };
      else {
        const prev = Number.isInteger(v.prev) && tree[v.prev];
        if (!prev) bad();
        const parents = indices(v.parents, prev.items.length, 2);
        if (!parents.length) bad();
        const settings = readSettings(v.settings);
        const round = prev.round + 1;
        const pool = candidates(
          A,
          parents.map(i => prev.items[i]),
          round,
          settings,
        );
        const ids = indices(v.ids, pool.length, 6);
        if (!ids.length) bad();
        node = { prev: v.prev, parents, settings, round, ids, items: ids.map(i => pool[i]) };
      }
      if (v.draft !== undefined) node.draft = readSettings(v.draft);
      node.picks = indices(v.picks, node.items.length, 2);
      node.stars = indices(v.stars, node.items.length, 6);
      tree.push(node);
    }
    if (!Number.isInteger(data.current) || !tree[data.current]) bad();
    return { tree, current: data.current };
  }
  function archive(tree, current) {
    return {
      version: 1,
      current,
      nodes: tree.map(({ prev, parents, settings, ids, picks, stars, draft }) => ({
        draft,
        prev,
        parents,
        settings,
        ids,
        picks,
        stars,
      })),
    };
  }
  const api = {
    initial,
    breed,
    name,
    strengths,
    candidates,
    order,
    familiarOnly,
    branch,
    readSettings,
    archive,
    restore,
  };
  if (typeof module != 'undefined' && module.exports) module.exports = api;
  else root.Evolution = api;
})(typeof globalThis != 'undefined' ? globalThis : this);
