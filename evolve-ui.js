(function () {
  'use strict';
  const el = id => document.getElementById(id),
    dialog = el('evolve'),
    E = Evolution;
  const start = () => ({ items: E.initial(Library.fresh, Projects), picks: [], stars: [], round: 0 });
  let state = start(),
    job = 0;
  let tree = [state],
    page;
  const storage = 'kaleidozoo.evolution.v1';
  const locks = { palette: 'evoLock', size: 'evoSize', motifs: 'evoMotifs', split: 'evoLayout' };
  const status = message => {
    el('evoStatus').textContent = message;
  };
  const sample = document.createElement('canvas');
  sample.width = sample.height = 40;
  function signature(canvas) {
    const ctx = sample.getContext('2d');
    ctx.clearRect(0, 0, 40, 40);
    ctx.drawImage(canvas, 0, 0, 40, 40);
    const pixels = new Uint32Array(ctx.getImageData(0, 0, 40, 40).data.buffer);
    if (pixels.every(v => v === pixels[0])) throw Error('Empty preview');
    return sample.toDataURL();
  }
  const scratch = document.createElement('canvas');
  function paint(c, s) {
    page ||= Region.page();
    const x = c.getContext('2d'),
      k = c.width / 600;
    const parts = Atlas.prepareParts(s, page);
    const pics = parts.map(({ q, R, l, pal }) => {
      const p = Atlas.make(q, R, l);
      if (p.error || !p.layers.length) throw Error('Pattern unavailable');
      p.ground = pal[0];
      p.pal = Atlas.inks(p) || pal;
      return p;
    });
    x.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
    x.fillStyle = s.col.gr;
    x.fillRect(-300, -300, 600, 600);
    Atlas.paint(x, pics, {
      u: 1,
      R: page,
      seam: true,
      edge: s.edge,
      ink: parts[0].l.ink,
      lend: (w, h) => {
        scratch.width = w;
        scratch.height = h;
        return scratch;
      },
    });
    if (s.b) {
      const mask = document.createElement('canvas');
      mask.className = 'evoMask';
      mask.width = mask.height = c.width;
      const m = mask.getContext('2d');
      m.setTransform(k, 0, 0, k, c.width / 2, c.height / 2);
      m.fillStyle = '#123352';
      m.fillRect(-300, -300, 600, 600);
      m.fillStyle = '#ffbd73';
      m.beginPath();
      for (const ring of parts[1].R.rings) {
        m.moveTo(...ring[0]);
        for (const pt of ring.slice(1)) m.lineTo(...pt);
        m.closePath();
      }
      m.fill('evenodd');
      c.parentNode.append(mask);
    }
  }
  const selected = () => state.picks.map(i => state.items[i]);
  let parentCard;
  function compare() {
    if (el('evoCompare').hidden || !el('evoCompare').open) return;
    const cards = state.picks.map(i => el('evoGrid').children[i]);
    if (cards.length === 1) {
      if (!parentCard) {
        const parent = tree[state.prev].items[state.parents[0]];
        parentCard = card(parent);
        paint(parentCard.querySelector('canvas'), parent.s);
      }
      cards.unshift(parentCard);
    }
    const map = el('evoSplit').checked;
    const [a, b] = cards.map(c => (map && c.querySelector('.evoMask')) || c.querySelector('canvas'));
    const ctx = el('evoPair').getContext('2d');
    const split = Math.round((a.width * el('evoReveal').value) / 100);
    ctx.drawImage(b, 0, 0);
    if (split) ctx.drawImage(a, 0, 0, split, a.height, 0, 0, split, a.height);
    if (split && split < a.width) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(split - 1, 0, 2, a.height);
    }
  }
  el('evoReveal').oninput = compare;
  el('evoCompare').ontoggle = compare;
  function update() {
    const picks = selected(),
      [a, b] = picks;
    for (const [i, button] of [...el('evoGrid').children].entries()) {
      const at = state.picks.indexOf(i);
      button.setAttribute('aria-pressed', at >= 0);
      button.toggleAttribute('data-star', state.stars.includes(i));
      button.querySelector('i').textContent = at < 0 ? '' : at ? 'B' : 'A';
    }
    const parent = state.round && a && !b;
    el('evoCompare').hidden = !b && !parent;
    el('evoCompare').querySelector('summary').textContent = parent ? 'Compare with parent A' : 'Compare A and B';
    el('evoCaption').textContent = parent ? 'Reveal more of parent A' : 'Reveal more of A';
    el('evoPair').setAttribute(
      'aria-label',
      parent ? 'Parent A on the left and selection on the right' : 'A on the left and B on the right',
    );
    compare();
    el('evoLearn').textContent = b
      ? 'A supplies the first motif. B offers a second motif and palette. Each result holds up to two motifs.'
      : a
        ? a.lesson
        : E.familiarOnly(tree, state)
          ? 'You’ve seen these drawings on this branch. Try releasing a lock or go back and pick a different parent.'
          : 'Pick one drawing to change it. Pick a second to combine their patterns.';
    el('evoPick').textContent =
      picks.map((v, i) => (i ? 'B · ' : 'A · ') + v.title).join('  +  ') ||
      (state.round ? 'Choose the next parent' : 'Choose a starting point');
    el('evoNext').disabled = !a;
    el('evoNext').textContent = b ? 'Mix A and B' : 'Evolve A';
    el('evoOpen').disabled = !a;
    el('evoBack').disabled = !state.round;
    el('evoRound').textContent = state.round ? 'Generation ' + state.round : 'Starting patterns';
    const pinned = state.stars.includes(state.picks[0]);
    el('evoStar').disabled = !a;
    el('evoStar').setAttribute('aria-pressed', pinned);
    el('evoStar').textContent = pinned ? '★ Favourite A' : '☆ Favourite A';
  }
  const label = (node, i) =>
    node.round
      ? '#' + i + ' · ' + node.parents.map(j => tree[node.prev].items[j].title).join(' + ')
      : 'Starting patterns';
  function pedigree() {
    const list = el('evoBranches'),
      stars = el('evoStars');
    list.replaceChildren();
    stars.replaceChildren(new Option('Choose a favourite', ''));
    tree.forEach((node, i) => {
      list.add(new Option(label(node, i), i, false, node === state));
      for (const j of node.stars) stars.add(new Option('#' + i + ' · ' + node.items[j].title, i + ':' + j));
    });
    stars.disabled = stars.length === 1;
    const line = el('evoLine');
    line.hidden = !state.round;
    if (state.round) line.textContent = label(state, tree.indexOf(state)) + ' · from #' + state.prev;
  }
  function card(v) {
    const btn = document.createElement('button'),
      c = document.createElement('canvas'),
      title = document.createElement('span');
    c.width = c.height = 320;
    btn.type = 'button';
    btn.disabled = true;
    title.textContent = v.title;
    const pic = document.createElement('div');
    pic.className = 'evoPicture';
    pic.append(c);
    btn.append(pic, title, document.createElement('i'));
    btn.onclick = () => {
      const i = Array.from(el('evoGrid').children).indexOf(btn);
      const at = state.picks.indexOf(i);
      if (at >= 0) state.picks.splice(at, 1);
      else if (state.picks.length === 2) state.picks[1] = i;
      else state.picks.push(i);
      el('evoReveal').value = '50';
      status('');
      update();
    };
    return btn;
  }
  function render(next = state, pool = next.items, seen = null) {
    const token = ++job,
      grid = el('evoGrid');
    const creating = !!seen;
    const order = creating ? E.order(pool, tree, next.prev) : pool.map((_, i) => i);
    const buttons = order.map(i => card(pool[i]));
    parentCard = null;
    el('evoReveal').value = '50';
    el('evoCompare').hidden = true;
    grid.classList.remove('guides');
    grid.replaceChildren(...buttons.slice(0, 6));
    el('evoGuide').hidden = el('evoKey').hidden = true;
    el('evoSplit').checked = false;
    for (const id of ['evoNext', 'evoOpen', 'evoStar', 'evoBack', 'evoSave', 'evoAmount', ...Object.values(locks)])
      el(id).disabled = true;
    status(creating ? 'Drawing variations…' : '');
    let at = 0,
      failed = 0;
    const ready = [];
    function draw() {
      if (token !== job || !dialog.open) return;
      const i = order[at],
        btn = buttons[at++],
        c = btn.querySelector('canvas');
      try {
        paint(c, pool[i].s);
        const key = signature(c);
        if (!creating || !seen.has(key)) {
          if (creating) {
            seen.add(key);
            next.items.push(pool[i]);
            next.ids.push(i);
          }
          ready.push(btn);
        }
      } catch (error) {
        failed++;
        if (!creating) {
          grid.replaceChildren();
          status('This branch could not be drawn. Try another branch or start over.');
          el('evoBack').disabled = !state.round;
          return;
        }
      }
      if (at < pool.length && ready.length < 6) return requestAnimationFrame(draw);
      if (!ready.length) {
        render(state);
        status(
          failed
            ? 'Could not draw the variations. Your earlier choices are safe.'
            : 'No distinct drawings. Try another selection or release a lock.',
        );
        return;
      }
      if (creating) {
        tree.push(next);
        state = next;
        status(
          failed
            ? 'Skipped ' + failed + ' unavailable variations.'
            : ready.length < 6
              ? 'Distinct choices available here · ' + ready.length
              : '',
        );
      }
      grid.replaceChildren(...ready);
      for (const b of ready) b.disabled = false;
      for (const id of ['evoSave', 'evoAmount', ...Object.values(locks)]) el(id).disabled = false;
      el('evoGuide').hidden =
        !state.items.some(v => v.s.b) && !(state.round && tree[state.prev].items[state.parents[0]].s.b);
      pedigree();
      update();
      if (creating) el('evoRound').focus({ preventScroll: true });
    }
    requestAnimationFrame(draw);
  }
  function visit(node) {
    state = node;
    setControls(node.draft || node.settings || defaults);
    dialog.scrollTop = 0;
    el('evoPanel').scrollTop = el('evoArt').scrollTop = 0;
    render();
  }
  el('evoSplit').onchange = () => {
    el('evoGrid').classList.toggle('guides', el('evoSplit').checked);
    el('evoKey').hidden = !el('evoSplit').checked;
    compare();
  };
  el('evoLaunch').onclick = () => {
    dialog.showModal();
    visit(state);
  };
  el('evoClose').onclick = () => dialog.close();
  el('evoBack').onclick = () => {
    if (!state.round) return;
    const { prev, parents, settings } = state;
    tree[prev].picks = parents.slice();
    tree[prev].draft = settings;
    visit(tree[prev]);
  };
  function controls() {
    const settings = { strength: +el('evoAmount').value };
    for (const [k, id] of Object.entries(locks)) settings[k] = el(id).checked;
    return settings;
  }
  function showLocks() {
    const active = Object.values(locks)
      .map(el)
      .filter(input => input.checked)
      .map(input => input.closest('label').textContent.trim());
    el('evoLocks').querySelector('summary').textContent = active.length
      ? 'Keeping · ' + active.join(', ')
      : 'Keep parts of A';
  }
  function setControls(settings) {
    el('evoAmount').value = String(settings.strength);
    for (const [k, id] of Object.entries(locks)) el(id).checked = settings[k];
    showLocks();
  }
  const defaults = controls();
  for (const id of ['evoAmount', ...Object.values(locks)]) {
    el(id).onchange = () => {
      state.draft = controls();
      showLocks();
      status('');
    };
  }
  let last;
  function keepPrevious() {
    last = { tree, state };
    el('evoRecover').hidden = false;
  }
  el('evoRecover').onclick = () => {
    tree = last.tree;
    visit(last.state);
    last = null;
    el('evoRecover').hidden = true;
  };
  el('evoReset').onclick = () => {
    keepPrevious();
    tree = [start()];
    visit(tree[0]);
  };
  el('evoNext').onclick = () => {
    const parents = selected();
    if (!parents.length) return;
    const round = state.round + 1;
    const settings = controls();
    const existing = E.branch(tree, tree.indexOf(state), state.picks, settings);
    if (existing) {
      visit(existing);
      status('Reopened this branch. Change a parent or setting to explore a new one.');
      return;
    }
    const pool = E.candidates(Atlas, parents, round, settings);
    if (!pool.length) {
      status('No new drawing fits. Release a lock or change the size range.');
      return;
    }
    const seen = new Set(state.picks.map(i => signature(el('evoGrid').children[i].querySelector('canvas'))));
    dialog.scrollTop = 0;
    el('evoPanel').scrollTop = el('evoArt').scrollTop = 0;
    render(
      {
        prev: tree.indexOf(state),
        parents: state.picks.slice(),
        settings,
        round,
        items: [],
        ids: [],
        picks: [],
        stars: [],
      },
      pool,
      seen,
    );
  };
  el('evoStar').onclick = () => {
    const [i] = state.picks;
    if (i == null) return;
    if (state.stars.includes(i)) state.stars = state.stars.filter(j => j !== i);
    else state.stars.push(i);
    pedigree();
    update();
  };
  el('evoBranches').onchange = e => visit(tree[+e.target.value]);
  el('evoStars').onchange = e => {
    if (!e.target.value) return;
    const [i, j] = e.target.value.split(':').map(Number);
    tree[i].picks = [j];
    visit(tree[i]);
  };
  el('evoSave').onclick = () => {
    try {
      localStorage.setItem(storage, JSON.stringify({ ...E.archive(tree, tree.indexOf(state)), controls: controls() }));
      status('Tree and favourites saved on this device.');
    } catch {
      status('Could not save. Check storage space or browser settings.');
    }
  };
  el('evoLoad').onclick = () => {
    try {
      const raw = localStorage.getItem(storage);
      if (!raw) return status('No saved tree on this device.');
      const data = JSON.parse(raw);
      const saved = E.restore(Atlas, start().items, data);
      saved.tree[saved.current].draft = E.readSettings(data.controls);
      keepPrevious();
      tree = saved.tree;
      visit(tree[saved.current]);
    } catch {
      status('Could not read that tree. Your current branches are safe.');
    }
  };
  el('evoForget').onclick = () => {
    try {
      localStorage.removeItem(storage);
      status('Saved copy deleted. The current tree is still open.');
    } catch {
      status('Cannot access storage on this device.');
    }
  };
  el('evoOpen').onclick = () => {
    const [v] = selected();
    if (!v) return;
    dialog.close();
    Library.present(structuredClone(v.s), 0, { step: 'play', returnTo: el('evoLaunch') });
  };
})();
