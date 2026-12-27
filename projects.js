/* A project is a recipe for an ordinary editable drawing. No separate save format. */
(function (root) {
  'use strict';
  const recipes = [
    {
      id: 'greeting',
      group: 'Cards',
      title: 'A greeting in Thai',
      use: 'Change the words · PNG',
      f: 'classic',
      k: 'yam',
      size: 56,
      shape: { t: 'word', s: 'สวัสดี', face: 'bold', fat: 0.12 },
      edge: 6,
      colors: ['#ffda81', '#93222b', '#153358', '#c34d31', '#173556'],
    },
    {
      id: 'cloth',
      group: 'Fabric',
      title: 'Flower print fabric',
      use: 'Repeat a Prajam yam tile · PNG',
      f: 'classic',
      k: 'yam',
      size: 112,
      colors: ['#143352', '#f38d6b', '#eac792', '#e74c39', '#fff1ce'],
    },
    {
      id: 'strip',
      group: 'Motion',
      title: 'A changing banner',
      use: 'Reorder the stages · MP4',
      f: 'morph',
      k: 'road',
      size: 54,
      shape: { t: 'page', r: '3:1' },
      p: { path: ['squares', 'fish', 'bird', 'diamonds'] },
      colors: ['#efe4cc', '#21354c', '#cb4627', '#548785'],
    },
    {
      id: 'stitch',
      group: 'Fabric',
      title: 'Lotus embroidery',
      use: 'Make a cross-stitch chart',
      f: 'grid',
      k: 'lotus',
      size: 8,
      colors: ['#f0dfc1', '#86243b', '#e55c41', '#295f4e', '#ca9e3f'],
    },
    {
      id: 'paper',
      group: 'Prints',
      title: 'Gift wrap',
      use: 'Make a seamless tile · PNG',
      f: 'wall',
      k: 'p6m',
      size: 193,
      colors: ['#123f39', '#bcd6a4', '#e9b753', '#f8ead0', '#e9694a'],
    },
    {
      id: 'poster',
      group: 'Prints',
      title: 'An optical art print',
      use: 'Resize a wall poster · SVG',
      f: 'art',
      k: 'waves',
      size: 32,
      shape: { t: 'page', r: '4:5' },
      colors: ['#ff704b', '#212147', '#ffecbf', '#b32940', '#59379b'],
    },
    {
      id: 'sun',
      group: 'Prints',
      title: 'A sunflower study',
      use: 'Try four seed angles · PNG',
      f: 'grow',
      k: 'sun',
      size: 42,
      colors: ['#17313d', '#f6b750', '#ffda8b', '#e67051', '#8eccb2'],
    },
    {
      id: 'waves',
      group: 'Fabric',
      title: 'An indigo scarf',
      use: 'Stagger the waves · SVG',
      f: 'classic',
      k: 'waves',
      size: 84,
      colors: ['#102342', '#e3e8ce', '#70b9c5', '#5390b3', '#f89f65'],
    },
    {
      id: 'heart',
      group: 'Cards',
      title: 'A folded heart',
      use: 'Find the triangles · PNG',
      f: 'classic',
      k: 'hemp',
      size: 106,
      shape: { t: 'stamp', k: 'heart' },
      colors: ['#ffdfd2', '#982146', '#bd3259', '#ed6661', '#702549'],
    },
    {
      id: 'star',
      group: 'Prints',
      title: 'A star mosaic',
      use: 'Trace eight points · SVG',
      f: 'star',
      k: 'star8',
      size: 46,
      colors: ['#162e46', '#e3ac5a', '#5ebda9', '#f4ebcd', '#3b83ac'],
    },
    {
      id: 'square',
      group: 'Fabric',
      title: 'A mirrored quilt',
      use: 'Spot the reflections · PNG',
      f: 'wall',
      k: 'p4m',
      size: 173,
      colors: ['#472641', '#fba269', '#f7dcad', '#c2dcca', '#c15567'],
    },
    {
      id: 'tilt',
      group: 'Cards',
      title: 'An op art postcard',
      use: 'Turn the squares · SVG',
      f: 'art',
      k: 'tilt',
      size: 38,
      shape: { t: 'page', r: '16:9' },
      colors: ['#f3ebd6', '#202348', '#f05d49', '#508eae', '#d69538'],
    },
  ];
  function create(base, r) {
    const [gr, ...mix] = r.colors;
    return {
      ...base,
      shape: structuredClone(r.shape || base.shape),
      edge: r.edge ?? base.edge,
      a: { ...base.a, seed: 73, p: { ...base.a.p, size: r.size, ...structuredClone(r.p || {}) } },
      col: { gr, mix, edge: '', name: '' },
    };
  }
  // One change at a time. Subsequent choices start from the selected result.
  function vary(s, knob, choice) {
    const q = s.a,
      { a, b, step } = knob;
    const scale = choice === 0 ? 0.72 : choice === 1 ? 1.38 : 1;
    const size = Math.min(b, Math.max(a, a + step * Math.round((q.p.size * scale - a) / step)));
    if (choice === 2) {
      const mix = s.col.mix;
      return { ...s, col: { ...s.col, name: '', mix: [...mix.slice(1), mix[0]] } };
    }
    return { ...s, a: { ...q, p: { ...q.p, size } } };
  }
  function choices(S, A) {
    if (S.b || S.a.tint || !recipes.some(r => r.f == S.a.f && r.k == S.a.k)) return [];
    const knob = A.knobsOf(S.a).find(n => n.k == 'size');
    if (!knob) return [];
    return ['Smaller', 'Larger', 'Recolour'].flatMap((label, i) => {
      // A road can already fill the available space even below the slider maximum.
      if (i === 1 && S.a.f === 'morph') {
        const path = [...S.a.p.path].reverse();
        if (JSON.stringify(path) === JSON.stringify(S.a.p.path)) return [];
        return [{ label: 'Reverse', next: { ...S, a: { ...S.a, p: { ...S.a.p, path } } } }];
      }
      const next = vary(S, knob, i);
      if (i < 2 ? next.a.p.size == S.a.p.size : JSON.stringify(next.col.mix) == JSON.stringify(S.col.mix)) return [];
      return [{ label, next }];
    });
  }
  const printSize = ({ w, h }, ppi = 300) => [w, h].map(v => Math.round((v * 25.4) / ppi));
  // Imported drawings need not follow the slider step. Never report the
  // period of a nearby rounded angle as the period of the drawing.
  function returnSteps(angle) {
    const scale = 1e6,
      turn = 360 * scale;
    let a = turn,
      b = Math.round(angle * scale);
    if (!Number.isSafeInteger(b) || b / scale !== angle) return null;
    while (b) [a, b] = [b, a % b];
    return turn / a;
  }
  const angles = [90, 120, 137.5, 144];
  const api = { angles, returnSteps, recipes, create, vary, choices, printSize };
  if (typeof module != 'undefined' && module.exports) module.exports = api;
  else root.Projects = api;
})(typeof globalThis != 'undefined' ? globalThis : this);
