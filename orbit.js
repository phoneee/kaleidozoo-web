/* Sticker Orbit 2027. Draw the two original image inputs only when a card
   opens, then let the ordinary editor own, replace and save both images. */
(function (root) {
  'use strict';
  const recipes = [
    ['cosmic-candy', 'Cosmic Candy', 'Find a wink · Flat'],
    ['alien-arcade', 'Alien Arcade', 'Look past the bricks'],
    ['bubble-trouble', 'Bubble Trouble', 'Find a grin · Stairs'],
  ].map(([id, title, use], index) => ({ id, title, use, orbit: index, group: 'Sticker Orbit 2027', f: 'stereo', k: 'photo' }));

  function create(id) {
    const s = Library.fresh('stereo', 'photo');
    s.shape = { t: 'page', r: '1:1' };
    const palettes = [
      ['251653', 'ff839f', 'fbefaa', '61f5de', 'a58aff', 'ffb557'],
      ['101d46', '8ce7ff', 'ff96eb', 'adff7b', '797dff', 'fff493'],
      ['441447', 'ff9d6a', 'f9ff99', '9c96ff', 'ff6cd5', '7efcf1'],
    ];
    const [ink, ...pop] = palettes[id].map(v => '#' + v);
    s.col = { gr: ink, mix: pop, edge: '', name: '' };
    Object.assign(s.a.p, {
      tex: 'pic',
      channel: 'alpha',
      alpha: 1,
      rep: 7,
      deep: 0.76,
      grain: 4,
      // The planet has two close contours where the ring crosses the globe.
      soft: id === 1 ? 1.8 : 0.45,
      back: ['flat', 'wall', 'stairs'][id],
    });

    const c = document.createElement('canvas'),
      x = c.getContext('2d');
    c.width = c.height = 500;
    const ellipse = (a, b, w, h, color, t = 0) => {
      x.beginPath();
      x.ellipse(a, b, w, h, t, 0, 2 * Math.PI);
      x.fillStyle = color;
      x.fill();
    };
    const shape = (path, color) => {
      x.fillStyle = color;
      x.fill(new Path2D(path));
    };
    const line = (path, color, w) => {
      x.strokeStyle = color;
      x.lineCap = 'round';
      x.lineWidth = w;
      x.stroke(new Path2D(path));
    };
    const hi = '#ffffff',
      drop = 'rgba(10,10,10,0.74)';
    if (id === 0) {
      shape('M65 265Q30 30 80 78L193 152H307L420 78Q470 30 435 265Z', hi);
      ellipse(250, 278, 195, 155, hi);
      x.globalCompositeOperation = 'destination-out';
      ellipse(166, 260, 27, 40, drop);
      line('M304 270Q334 214 370 266', drop, 25);
      line('M193 333Q214 378 250 333Q284 378 310 333', drop, 20);
    } else if (id === 1) {
      ellipse(250, 248, 146, 146, hi);
      x.globalCompositeOperation = 'destination-out';
      ellipse(250, 248, 207, 69, hi, -0.46);
      x.globalCompositeOperation = 'source-over';
      ellipse(250, 248, 237, 49, hi, -0.46);
      shape('M82 60L95 91L125 101L95 113L82 145L70 113L36 101L70 91Z', hi);
      ellipse(421, 395, 30, 30, hi);
    } else {
      ellipse(162, 146, 62, 128, hi, -0.3);
      ellipse(340, 146, 62, 128, hi, 0.32);
      ellipse(250, 318, 182, 144, hi);
      x.globalCompositeOperation = 'destination-out';
      ellipse(172, 296, 21, 26, hi);
      ellipse(328, 296, 21, 26, hi);
      shape('M185 350H315Q310 441 250 429Q190 430 185 350', drop);
    }
    s.a.img = Library.addPicture(c);
    c.width = 1000;
    c.height = 2780;
    let seed = 2026 + s.a.seed + id;
    const f = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    x.fillStyle = ink;
    x.fillRect(0, 0, c.width, c.height);
    const star = 'M0 -100Q10 -10 84 0Q10 8 0 100Q-8 8 -84 0Q-10 -10 0 -100';
    for (let i = 0; i < 2200; i++) {
      x.save();
      x.translate(f() * 1000, f() * 2780);
      x.rotate(f() * 6);
      const r = 5 + f() ** 2 * 25;
      x.scale(r / 80, r / 80);
      const col = pop[Math.floor(f() * 5)];
      if (i % 3) ellipse(0, 0, 65, 40, col);
      else shape(star, col);
      x.restore();
    }
    for (let row = 0; row < 7; row++)
      for (let col = 0; col < 2; col++) {
        x.save();
        x.translate(282 + col * 388 + 45 * f(), 200 + row * 391 + 25 * f());
        x.rotate((f() - 0.5) * 0.9);
        const a = pop[(row + 2 * col) % 5],
          b = pop[(row + 2 * col + 2) % 5];
        const outline = (p, color) => {
          line(p, ink, 43);
          line(p, hi, 23);
          shape(p, color);
        };
        const kind = (row + col + id) % 4;
        if (kind === 0) outline('M-145 0L-145 -138L-44 -90H44L145 -138V0C148 163 -148 163 -145 0Z', a);
        if (kind === 1)
          outline(
            'M-128 32Q-166 -34 -83 -61Q-147 -180 -52 -147Q-12 -124 0 -75Q41 -189 101 -146Q130 -130 88 -62Q205 85 32 119Q-96 146 -128 32Z',
            a,
          );
        if (kind === 2) {
          line('M0 -55V-126', hi, 17);
          ellipse(0, -133, 31, 31, b);
          outline('M-102 -88H102Q157 -88 157 -26V49Q157 102 102 102H-102Q-157 102 -157 49V-26Q-157 -88 -102 -88Z', a);
        }
        if (kind === 3) outline('M-138 20C-140 -138 138 -138 138 20V121L72 93L0 130L-72 93L-138 121Z', a);
        ellipse(-61, 0, 16, 26, ink);
        if (row % 2) line('M36 7Q59 -26 83 7', ink, 17);
        else ellipse(61, 0, 16, 26, ink);
        ellipse(-94, 32, 26, 14, b);
        ellipse(94, 32, 26, 14, b);
        if (row % 3 === 1) {
          ellipse(0, 45, 28, 31, ink);
          ellipse(0, 67, 17, 16, '#ff5287');
        } else line('M-28 38Q0 78 28 38', ink, 15);
        x.translate(163, -132);
        x.scale(0.62, 0.62);
        shape(star, b);
        x.restore();
      }
    s.a.texture = Library.addPicture(c);
    return s;
  }
  root.StickerOrbit = { recipes, create };
})(globalThis);
