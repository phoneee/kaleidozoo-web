/* Pictures made of crossings. Upright threads have one colour, level threads another; the thread that lies on top at a crossing
   gives it its colour, so a small picture of dots tells every crossing which one that is. Weavers call such a plan a draft. */
(function (root) {
  'use strict';
  const { max, abs, floor, ceil, round, sqrt } = Math,
    mod = (a, n) => ((a % n) + n) % n;

  /* ---------- a picture as text: width.height.rows, each row in hexadecimal digits ---------- */
  const MOST = 160,
    write = R => {
      const w = max(...R.map(r => r.length)),
        n = ceil(w / 4);
      return `${w}.${R.length}.${R.map(r => {
        let s = '';
        for (let i = 0; i < n; i++) {
          let v = 0;
          for (let j = 0; j < 4; j++) v = v * 2 + (r[4 * i + j] == '#' ? 1 : 0);
          s += v.toString(16);
        }
        return s;
      }).join('')}`;
    };
  const full = s => s.trim().split(/\s+/),
    half = s => full(s).map(r => r + [...r].reverse().join('').slice(1)),
    grid = (w, f, h = w) =>
      Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (f(x, y) ? '#' : '.')).join('')); // half: the left half, its last column runs through the middle
  const eight = (r, L) => {
    const S = new Set(L.map(([a, b]) => a + ',' + b));
    return grid(2 * r + 1, (x, y) => {
      const a = abs(x - r),
        b = abs(y - r);
      return S.has(max(a, b) + ',' + (a + b - max(a, b)));
    });
  }; // one eighth of a star, from its middle outwards
  /* key, name, kind, rows, and how many threads lie between one and the next */
  const LIST = [
    [
      'flake',
      'Snowflake',
      'pic',
      eight(8, [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
        [4, 0],
        [5, 0],
        [6, 0],
        [7, 0],
        [8, 0],
        [4, 1],
        [5, 2],
        [6, 1],
        [7, 2],
        [2, 2],
        [3, 3],
        [4, 4],
        [5, 5],
        [6, 6],
        [6, 4],
      ]),
      3,
    ],
    [
      'rose',
      'Nordic star',
      'pic',
      eight(
        8,
        Array.from({ length: 81 }, (_, i) => [i % 9, floor(i / 9)]).filter(
          ([a, b]) => b > 0 && b < 5 && a > b && a < b + 5,
        ),
      ),
      3,
    ],
    [
      'tree',
      'Fir tree',
      'pic',
      half(
        `......# .....## ....### .....## ....### ...#### ....### ...#### ..##### ...#### ..##### .###### ####### .....## .....##`,
      ),
      3,
    ],
    [
      'deer',
      'Reindeer',
      'pic',
      full(`
    .........#..#.#..
    .........##.#.##.
    ..........#####..
    ............##...
    ............####.
    ...........######
    #..........####..
    ##........####...
    .############....
    ..###########....
    ..##########.....
    ..##########.....
    ..##.#....##.#...
    ..#..#....#..#...
    ..#..#....#..#...
    ..#..#....#..#...
    .##.##...##.##...`),
      4,
    ],
    [
      'gift',
      'Gift',
      'pic',
      half(`..##.. .#..#. ..##.# ...... ###### ####.# ...... .###.# .###.# .###.# .###.# .#####`),
      4,
    ],
    [
      'bell',
      'Bell',
      'pic',
      half(`.....# ....## ...### ...### ..#### ..#### ..#### ..#### .##### ###### ...... ....##`),
      4,
    ],
    [
      'cane',
      'Candy cane',
      'pic',
      full(
        `..####.. .######. ###..### ##....## ##....## ......## ......## ......## ......## ......## ......## ......##`,
      ),
      5,
    ],
    [
      'candle',
      'Candle',
      'pic',
      half(`....# ...## ...## ....# ..... ..### ..### ..### ..### ..### ..### ..### ##### .####`),
      4,
    ],
    [
      'star',
      'Star',
      'pic',
      half(`......# ......# .....## .....## ####### .###### ..##### ...#### ...#### ..##### ..###.. .##....`),
      4,
    ],
    ['heart', 'Heart', 'pic', half(`.###.. #####. ###### ###### ###### .##### ..#### ...### ....## .....#`), 4],
    [
      'moon',
      'Moon and star',
      'pic',
      full(`
    ....####........
    ..####..........
    .####......#....
    .###......###...
    ####....#######.
    ####.....#####..
    ####.....##.##..
    ####............
    .####.......##..
    .#####.....###..
    ..###########...
    ....#######.....`),
      4,
    ],
    [
      'elephant',
      'Elephant',
      'pic',
      full(`
    ....#######.........
    ..############.###..
    .#################..
    .#######.########.#.
    #.######.###########
    #.######.########.##
    #.#######.######..##
    ..##############..##
    ..#############...##
    ..####....#####..##.
    ..####....#####.##..
    ..###......####.....
    ..###......####.....`),
      4,
    ],
    [
      'pumpkin',
      'Pumpkin',
      'pic',
      half(`......# .....## ..###.# .###### ###.### ##..### ####### ####### #.#.#.# ##..... .###### ..#####`),
      4,
    ],
    [
      'bat',
      'Bat',
      'pic',
      half(`#.....#.. ##....##. ###...### ######### ######### .######## .##.##### ..#..#.## .......## ........#`),
      4,
    ],
    [
      'bunny',
      'Bunny',
      'pic',
      half(`.##... .##... .###.. .###.. ..##.. .##### ###### ##.### ###### #####. .##### ..####`),
      4,
    ],
    [
      'lotus',
      'Lotus',
      'pic',
      half(
        `........# .......## .......## ...#..### ...##.### #..##.### ##.##.### ###.#.### .###..### ..##..### ...###### .....####`,
      ),
      4,
    ],
    [
      'bird',
      'Bird',
      'pic',
      full(
        `.........###.. ........#####. ........##.### #.......#####. ##.....#####.. .############. ..##########.. ....#######... ......###..... .......#.#.... ......##.##...`,
      ),
      4,
    ],
    [
      'cat',
      'Cat',
      'pic',
      full(
        `#..#........ ####........ ####.....##. ####......## .###.......# ..###.....## ..########## ..#########. ..#########. ..#########. ..##.#..#.#. ..#..#..#.#. ..#..#..#.#.`,
      ),
      4,
    ],
    [
      'house',
      'House',
      'pic',
      half(`......# .....## ....### ...#### ..##### .###### ####### .###### .##..## .##..#. .#####. .#####.`),
      4,
    ],
    [
      'boat',
      'Boat',
      'pic',
      full(
        `......#....... .....##.#..... ....###.##.... ...####.###... ..#####.####.. .######.#####. ......#....... ############## .############. ..##########..`,
      ),
      4,
    ],
    ['twill', 'Twill', 'net', grid(4, (x, y) => (x + y) % 4 < 2)],
    ['herring', 'Herringbone', 'net', grid(14, (x, y) => ((x < 8 ? x : 14 - x) + y) % 4 < 2, 4)],
    ['eye', "Bird's eye", 'net', grid(8, (x, y) => [0, 2, 4, 6].includes(abs(x - 3.5) + abs(y - 3.5) - 1))],
    ['hound', 'Houndstooth', 'net', grid(8, (x, y) => ((x + y) % 4 < 2 ? x : y) < 4)],
    [
      'key',
      'Greek key',
      'net',
      full(
        `########## #......... #.#######. #.#.....#. #.#.###.#. #.#...#.#. #.#####.#. #.......#. #########. ..........`,
      ),
    ],
    [
      'diamond',
      'Diamonds',
      'net',
      grid(12, (x, y) => {
        const d = abs(x - 5.5) + abs(y - 5.5);
        return d < 3 || (d > 4 && d < 7);
      }),
    ],
    ['basket', 'Big basket', 'net', grid(6, (x, y) => x < 3 == y < 3)],
    ['stairs', 'Stairs', 'net', grid(8, (x, y) => mod((x >> 1) + (y >> 1), 4) < 2)],
  ];
  const KEYS = new Map(LIST.map(l => [l[0], l])),
    memo = new Map(),
    FORM = /^(\d{1,3})\.(\d{1,3})\.([0-9a-f]+)$/;
  function read(s) {
    // { w, h, at(x, y) }, or null
    if (typeof s != 'string') return null;
    if (memo.has(s)) return memo.get(s);
    const own = KEYS.get(s),
      m = (own ? write(own[3]) : s).match(FORM);
    if (!m) return null;
    const w = +m[1],
      h = +m[2],
      n = ceil(w / 4);
    if (w < 2 || h < 2 || w > MOST || h > MOST || m[3].length != n * h) return null;
    const B = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) B[y * w + x] = (parseInt(m[3][y * n + (x >> 2)], 16) >> (3 - (x & 3))) & 1;
    const v = {
      w,
      h,
      at: (x, y) => x >= 0 && y >= 0 && x < w && y < h && B[y * w + x] == 1,
      net: !!own && own[2] == 'net',
      gap: own && own[4] != null ? own[4] : 4,
    };
    memo.set(s, v);
    if (memo.size > 300) memo.delete(memo.keys().next().value);
    return v;
  }
  const valid = s => !!read(s),
    nameOf = s => (KEYS.has(s) ? KEYS.get(s)[1] : 'Your own');

  /* ---------- which thread is on top ----------
   u and v count threads from the middle of the shape: 0, 1, 2 where a thread runs through the middle, else 1/2, 3/2 */
  function draft(o) {
    const m = read(o.mot) || read('flake'),
      { w, h } = m,
      one = !!o.once,
      g = m.net || one ? 0 : o.gap == null ? m.gap : o.gap,
      W = w + g,
      H = h + max(0, g - 1),
      drop = !m.net && !one && g > 0 && o.drop !== false,
      odd = [w % 2, h % 2];
    const at = (u, v) => {
      let x = round((o.flip ? -u : u) + (w - 1) / 2),
        y = round(v + (h - 1) / 2);
      if (one) return m.at(x, y);
      const r = floor(y / H);
      if (drop && mod(r, 2)) x += W >> 1;
      return m.at(mod(x, W), y - r * H);
    }; // every second row begins half a step further on
    const up = !o.hold
      ? at
      : (u, v) => {
          const s = mod(round(u - odd[0] / 2 + 0.25) + 2 * round(v - odd[1] / 2 + 0.25), 5);
          return at(u, v) ? s != 0 : s == 2;
        }; // where one thread would lie on top for long, every fifth crossing holds it: the steps of a satin
    return { odd, up, w: W, h: H, m };
  }
  const across = o => {
    const m = read(o.mot) || read('flake');
    return m.net ? max(18, 2.4 * m.w) : 1.3 * (m.w + m.gap);
  }; // how many threads a place needs across, so that the motif can be recognised in it

  /* ---------- words, in letters five threads wide ---------- */
  const FONT = new Map(
    `A.###./#...#/#...#/#####/#...#/#...#/#...# B####./#...#/#...#/####./#...#/#...#/####. C.####/#..../#..../#..../#..../#..../.#### D####./#...#/#...#/#...#/#...#/#...#/####. E#####/#..../#..../####./#..../#..../##### F#####/#..../#..../####./#..../#..../#.... G.####/#..../#..../#..##/#...#/#...#/.#### H#...#/#...#/#...#/#####/#...#/#...#/#...# I###/.#./.#./.#./.#./.#./### J..###/...#./...#./...#./...#./#..#./.##.. K#...#/#..#./#.#../##.../#.#../#..#./#...# L#..../#..../#..../#..../#..../#..../##### M#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...# N#...#/##..#/##..#/#.#.#/#..##/#..##/#...# O.###./#...#/#...#/#...#/#...#/#...#/.###. P####./#...#/#...#/####./#..../#..../#.... Q.###./#...#/#...#/#...#/#.#.#/#..#./.##.# R####./#...#/#...#/####./#.#../#..#./#...# S.####/#..../#..../.###./....#/....#/####. T#####/..#../..#../..#../..#../..#../..#.. U#...#/#...#/#...#/#...#/#...#/#...#/.###. V#...#/#...#/#...#/#...#/.#.#./.#.#./..#.. W#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...# X#...#/#...#/.#.#./..#../.#.#./#...#/#...# Y#...#/#...#/.#.#./..#../..#../..#../..#.. Z#####/....#/...#./..#../.#.../#..../##### 0.###./#..##/#.#.#/#.#.#/#.#.#/##..#/.###. 1.#./##./.#./.#./.#./.#./### 2.###./#...#/....#/...#./..#../.#.../##### 3####./....#/....#/.###./....#/....#/####. 4...#./..##./.#.#./#..#./#####/...#./...#. 5#####/#..../####./....#/....#/#...#/.###. 6.###./#..../#..../####./#...#/#...#/.###. 7#####/....#/...#./...#./..#../..#../..#.. 8.###./#...#/#...#/.###./#...#/#...#/.###. 9.###./#...#/#...#/.####/....#/....#/.###. !#/#/#/#/#/./# ../././././#/# ,../../../../../.#/#. -.../.../.../###/.../.../... '#/#/././././. &.##../#..#./#.#../.#.../#.#.#/#..#./.##.# +...../..#../..#../#####/..#../..#../..... ?.###./#...#/....#/...#./..#../...../..#.. :./#/#/./#/#/. *...../#.#.#/.###./#####/.###./#.#.#/..... ♥...../.#.#./#####/#####/.###./..#../.....`
      .split(' ')
      .map(g => [g[0], g.slice(1).split('/')]),
  );
  function words(text, ratio = 2) {
    // the letters as threads, in the number of lines that fills a place of this shape best; null when a sign is missing from the alphabet
    const L = String(text)
      .normalize('NFC')
      .toUpperCase()
      .replace(/[’‘]/g, "'")
      .replace(/[–—]/g, '-')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!L.length || L.some(w => [...w].some(c => !FONT.has(c)))) return null;
    const long = w => [...w].reduce((s, c) => s + FONT.get(c)[0].length + 1, -1);
    let best = null;
    for (let n = 1; n <= L.length; n++) {
      const T = [];
      let limit = max(...L.map(long));
      const fill = lim => {
        const o = [];
        let l = [],
          s = -4;
        for (const w of L) {
          if (l.length && s + 4 + long(w) > lim) {
            o.push(l);
            l = [];
            s = -4;
          }
          l.push(w);
          s += 4 + long(w);
        }
        o.push(l);
        return o;
      };
      while (fill(limit).length > n) limit++;
      T.push(...fill(limit));
      const w = max(...T.map(l => l.reduce((s, q) => s + long(q) + 4, -4))),
        h = T.length * 10 - 3,
        bad = abs(Math.log((w + 6) / (h + 6) / ratio));
      if (w <= MOST - 2 && h <= MOST - 2 && (!best || bad < best.bad - 1e-9)) best = { T, w, h, bad };
    }
    if (!best) return null;
    const R = Array.from({ length: best.h }, () => Array(best.w).fill('.'));
    best.T.forEach((l, i) => {
      let x = (best.w - l.reduce((s, q) => s + long(q) + 4, -4)) >> 1;
      for (const w of l) {
        for (const c of w) {
          const g = FONT.get(c);
          g.forEach((r, y) =>
            [...r].forEach((q, k) => {
              if (q == '#') R[i * 10 + y][x + k] = '#';
            }),
          );
          x += g[0].length + 1;
        }
        x += 3;
      }
    });
    return write(R.map(r => r.join('')));
  }
  /* ---------- a picture: parted into light and dark at the value that separates the two best (N. Otsu, 1979) ---------- */
  function of(px, w, h) {
    const n = w * h,
      V = new Uint8Array(n),
      H = new Float64Array(256);
    let clear = 0;
    for (let i = 0; i < n; i++) {
      const a = px[4 * i + 3] / 255;
      if (a < 0.5) clear++;
      V[i] = round(255 - a * (255 - (0.299 * px[4 * i] + 0.587 * px[4 * i + 1] + 0.114 * px[4 * i + 2])));
    }
    let ink;
    if (clear > 0.04 * n && clear < 0.98 * n) ink = i => px[4 * i + 3] > 127;
    else {
      V.forEach(v => H[v]++);
      let sum = 0;
      H.forEach((c, v) => (sum += c * v));
      let a = 0,
        s = 0,
        best = 0,
        t = -1;
      for (let v = 0; v < 255; v++) {
        a += H[v];
        if (!a || a == n) continue;
        s += v * H[v];
        const q = (a * (n - a) * (s / a - (sum - s) / (n - a)) ** 2) / (n * n);
        if (q > best) {
          best = q;
          t = v;
        }
      }
      if (best < 60) return null;
      let rim = 0,
        m = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (!x || !y || x == w - 1 || y == h - 1) {
            m++;
            if (V[y * w + x] <= t) rim++;
          }
      const dark = rim * 2 <= m;
      ink = i => V[i] <= t == dark;
    } // what fills most of the rim is the ground
    let some = 0;
    const R = Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) => {
        const q = ink(y * w + x);
        if (q) some++;
        return q ? '#' : '.';
      }).join(''),
    );
    return some ? write(R) : null;
  }
  const O = { LIST, MOST, write, read, valid, nameOf, draft, across, words, of };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Motifs = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
