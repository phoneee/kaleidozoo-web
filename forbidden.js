// Each print uses one uncut historical picture and a separate sculpted height field.
(function (root) {
  'use strict';
  const recipes = [
    [
      'ride',
      'Jacques-Louis David',
      'The longest campaign',
      'The emperor reports another thousand miles before breakfast.',
      'Napoleon Crossing the Alps',
      'The horse has been charging all morning. The nursery floor is still the border.',
    ],
    [
      'spin',
      'Katsushika Hokusai',
      'The inquiry',
      'The committee has ruled out human involvement.',
      'The Great Wave off Kanagawa',
      'They found the epicentre in the chairman’s teacup. He’s still stirring.',
    ],
    [
      'panic',
      'Edvard Munch · 1893',
      'Breaking news',
      'A fresh outrage every hour, on the hour.',
      'The Scream',
      'The news cycle needs just one thing from you. Keep turning the handle.',
    ],
    [
      'border',
      'James Gillray · 1805',
      'Empire buffet',
      'Table for two. Everyone else is on the menu.',
      'The Plumb-pudding in Danger',
      'They split the world. Who gets the fuse?',
    ],
    [
      'temple',
      'Nicolas Poussin',
      'In gold we trust',
      'The gods now accept small change.',
      'The Adoration of the Golden Calf',
      'The halo went to the one who kept the money.',
    ],
    [
      'choir',
      'Hieronymus Bosch',
      'All aboard',
      'The crew thinks it’s a cruise.',
      'Ship of Fools',
      'The ship is the bait. The fish has been steering all along.',
    ],
  ].map(([print, topic, title, use, art, answer]) => ({
    id: 'print-' + print,
    print,
    topic,
    title,
    use,
    art,
    answer,
    group: 'Forbidden Gallery',
    f: 'stereo',
    k: 'photo',
  }));

  const find = q => q.k === 'photo' && q.p.channel === 'alpha' && recipes.find(r => FinePrint[r.print].a.img === q.img);

  // Light the very same alpha samples the stereo solver reads. Moving the
  // lamp changes only the answer view, never the drawing or its history.
  function reveal(q, album, paint = false) {
    const r = find(q),
      field = album.get(q.img)?.read;
    if (!r || !field) return;
    const dialog = document.getElementById('relief');
    dialog.querySelector('h2').textContent = r.title;
    const art = paint && album.get(q.texture)?.canvas;
    dialog.querySelector('p').textContent = art
      ? 'Move the light across the brushstrokes. What rises out of the paint?'
      : r.answer;
    const canvas = dialog.querySelector('canvas'),
      lamp = dialog.querySelector('input');
    const { w, h, F } = field,
      z = F[3];
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d'),
      frame = ctx.createImageData(w, h);
    let base;
    if (art) {
      const scale = Math.min(w / art.width, h / art.height);
      const width = art.width * scale,
        height = art.height * scale;
      ctx.fillStyle = '#0a232c';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(art, (w - width) / 2, (h - height) / 2, width, height);
      base = ctx.getImageData(0, 0, w, h).data;
    }
    lamp.value = -45;
    lamp.oninput = () => {
      const angle = (lamp.valueAsNumber * Math.PI) / 180;
      const sx = Math.sin(angle) * 0.8,
        sy = Math.cos(angle) * 0.8;
      for (let i = 0; i < w * h; i++) {
        const dx = (z[i + 2] - z[i - 2]) * w * 0.0375 || 0;
        const dy = (z[i + 2 * w] - z[i - 2 * w]) * w * 0.0375 || 0;
        const diffuse = (0.6 - sx * dx + sy * dy) / Math.sqrt(1 + dx * dx + dy * dy);
        const light = Math.max(0, 0.34 + 0.54 * diffuse + 0.22 * z[i]);
        const shine = 3600 * Math.max(0, diffuse - 0.84) ** 2;
        const edge = Math.min(1, 8 * z[i]);
        if (base) {
          // Let the raking light pick out slopes, keeping untouched paint intact.
          const shade = edge * (diffuse - 0.6);
          for (let c = 4 * i; c < 4 * i + 3; c++)
            frame.data[c] = base[c] * (1 + Math.min(0, shade)) + Math.max(0, shade) * 265 + edge * shine;
        } else {
          frame.data[4 * i] = 10 + edge * (17 + 228 * light + shine);
          frame.data[4 * i + 1] = 35 + edge * (-6 + 179 * light + shine);
          frame.data[4 * i + 2] = 44 + edge * (7 + 75 * light + shine);
        }
        frame.data[4 * i + 3] = 255;
      }
      ctx.putImageData(frame, 0, 0);
    };
    lamp.oninput();
    dialog.onclose = () => {
      lamp.oninput = null;
    };
    dialog.showModal();
  }
  root.Forbidden = { recipes, find, reveal };
})(globalThis);
