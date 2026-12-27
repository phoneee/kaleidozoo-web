/* The gallery uses snapshots from tools/gallery.mjs, so opening the home page
   doesn't render drawings or change the active editor's history. */
(function () {
  'use strict';
  const projects = [...Projects.recipes.slice(0, 3), ...StickerOrbit.recipes, ...Projects.recipes.slice(3), ...Forbidden.recipes];
  function create(r) {
    if (r.print) return Library.clean(FinePrint[r.print]);
    if (r.orbit != null) return StickerOrbit.create(r.orbit);
    return Projects.create(Library.fresh(r.f, r.k), r);
  }
  const cards = document.getElementById('projects');
  const filters = document.getElementById('uses');
  const tip = document.getElementById('printTip');
  for (const group of ['All', ...new Set(projects.map(r => r.group))]) {
    const filter = document.createElement('button');
    filter.type = 'button';
    filter.textContent = group;
    filter.setAttribute('aria-pressed', group === 'All');
    filter.onclick = () => {
      tip.hidden = group !== Forbidden.recipes[0].group;
      for (const b of filters.children) b.setAttribute('aria-pressed', b === filter);
      for (const card of cards.children) card.hidden = group !== 'All' && group !== card.dataset.group;
    };
    filters.append(filter);
  }
  for (const r of projects) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.project = r.id;
    button.dataset.group = r.group;
    const print = r.print && FinePrint[r.print];
    const preview = print ? print.src[print.a.texture] : 'project-' + r.id + '.webp';
    button.innerHTML = `<img src="${preview}" width="840" height="420" alt="" decoding="async"><span><b>${r.title}</b><small>${r.use}</small></span><i aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20"><path d="M4 16 16 4M5 4h11v11" fill="none" stroke="currentColor" stroke-width="2"/></svg></i>`;
    if (print) {
      button.querySelector('img').alt = r.art;
      button.dataset.topic = r.topic;
      const label = document.createElement('strong');
      label.textContent = r.topic;
      button.querySelector('span').prepend(label);
    }
    button.onclick = () =>
      Library.present(create(r), 0, {
        step: r.shape?.t === 'word' ? 'shape' : 'play',
        returnTo: button,
      });
    cards.append(button);
  }
  document.getElementById('browseFamilies').onclick = () => {
    const title = document.getElementById('familyTitle');
    title.focus({ preventScroll: true });
    title.scrollIntoView();
  };
  // Render only when the visitor opens the panel, without touching the editor history.
  async function previewChoices(box, region, choices, apply, lend, make, current, original) {
    if (box.childElementCount) return;
    const A = Atlas,
      queue = [];
    function drawCard(c, next, pic, ink) {
      const [x0, y0, x1, y1] = pic.room || region.box,
        k = Math.min(180 / (x1 - x0), 120 / (y1 - y0)),
        x = c.getContext('2d');
      x.fillStyle = next.col.gr;
      x.fillRect(0, 0, c.width, c.height);
      x.setTransform(k, 0, 0, k, 99 - ((x0 + x1) * k) / 2, 68 - ((y0 + y1) * k) / 2);
      A.paint(x, [pic], { u: 1, lend, edge: next.edge, ink: ink, R: region });
    }
    for (const { label, next } of choices) {
      const button = document.createElement('button'),
        c = document.createElement('canvas');
      c.width = 198;
      c.height = 136;
      button.type = 'button';
      const hint = document.createElement('small');
      hint.textContent =
        label === 'Reverse' ? 'Last stage first' : label === 'Recolour' ? 'Rotate inks' : 'Size ' + next.a.p.size;
      button.append(c, label, hint);
      button.onclick = () => {
        apply(next);
        document.getElementById('variants')?.querySelector('summary').focus({ preventScroll: true });
      };
      box.append(button);
      queue.push(async () => {
        if (!button.isConnected) return;
        const { l, pal } = A.partStyle(next, 0, region);
        const pic = await make(next.a, region, l, pal);
        if (!pic || !button.isConnected) return;
        pic.ground = pal[0];
        pic.pal = A.inks(pic) || pal;
        drawCard(c, next, pic, l.ink);
      });
    }
    const now = document.createElement('figure'),
      ref = document.createElement('canvas');
    ref.width = 198;
    ref.height = 136;
    now.append(ref, 'Current · ' + current.a.p.size);
    box.append(now);
    drawCard(ref, current, original, A.partStyle(current, 0, region).l.ink);
    for (const draw of queue) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (!box.isConnected || !box.childElementCount) return;
      await draw();
    }
  }
  window.Gallery = { projects, create, previewChoices };
})();
