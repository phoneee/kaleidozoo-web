/* Letters to put patterns in. [id, what people see, weight, family, scripts]; scripts: l Latin, t Thai, j Japanese, k Korean, a Arabic, d Devanagari, c Cyrillic, g Greek.
   A font is fetched only when the Words panel is open. Add one line to add a font (it has to be on Google Fonts, with an open licence). */
(function (root) {
  'use strict';
  const FONTS = [
    ['bold', 'Kanit', 800, 'Kanit', 'lt'],
    ['serif', 'Chonburi', 400, 'Chonburi', 'lt'],
    ['hand', 'Mali', 700, 'Mali', 'lt'],
    ['mitr', 'Mitr', 700, 'Mitr', 'lt'],
    ['pridi', 'Pridi', 700, 'Pridi', 'lt'],
    ['trirong', 'Trirong', 800, 'Trirong', 'lt'],
    ['k2d', 'K2D', 800, 'K2D', 'lt'],
    ['petch', 'Chakra Petch', 700, 'Chakra Petch', 'lt'],
    ['bai', 'Bai Jamjuree', 700, 'Bai Jamjuree', 'lt'],
    ['itim', 'Itim', 400, 'Itim', 'lt'],
    ['sriracha', 'Sriracha', 400, 'Sriracha', 'lt'],
    ['charm', 'Charm', 700, 'Charm', 'lt'],
    ['charmonman', 'Charmonman', 700, 'Charmonman', 'lt'],
    ['srisakdi', 'Srisakdi', 700, 'Srisakdi', 'lt'],
    ['kodchasan', 'Kodchasan', 700, 'Kodchasan', 'lt'],
    ['fahkwang', 'Fahkwang', 700, 'Fahkwang', 'lt'],
    ['pattaya', 'Pattaya', 400, 'Pattaya', 'ltc'],
    ['bungee', 'Bungee', 400, 'Bungee', 'l'],
    ['alfa', 'Alfa Slab One', 400, 'Alfa Slab One', 'l'],
    ['abril', 'Abril Fatface', 400, 'Abril Fatface', 'l'],
    ['lobster', 'Lobster', 400, 'Lobster', 'lc'],
    ['pacifico', 'Pacifico', 400, 'Pacifico', 'lc'],
    ['shrik', 'Shrikhand', 400, 'Shrikhand', 'l'],
    ['fredoka', 'Fredoka', 700, 'Fredoka', 'l'],
    ['rubik', 'Rubik Mono', 400, 'Rubik Mono One', 'lc'],
    ['bowlby', 'Bowlby One', 400, 'Bowlby One', 'l'],
    ['righteous', 'Righteous', 400, 'Righteous', 'l'],
    ['cinzel', 'Cinzel', 800, 'Cinzel', 'l'],
    ['fraktur', 'Blackletter', 700, 'UnifrakturCook', 'l'],
    ['pixel', 'Pixels', 400, 'Press Start 2P', 'lcg'],
    ['ops', 'Black Ops', 400, 'Black Ops One', 'lc'],
    ['playfair', 'Playfair', 900, 'Playfair Display', 'lc'],
    ['dela', 'Dela Gothic', 400, 'Dela Gothic One', 'ljcg'],
    ['reggae', 'Reggae', 400, 'Reggae One', 'ljc'],
    ['rampart', 'Potta', 400, 'Potta One', 'lj'],
    ['blackhan', 'Black Han', 400, 'Black Han Sans', 'lk'],
    ['jua', 'Jua', 400, 'Jua', 'lk'],
    ['lalezar', 'Lalezar', 400, 'Lalezar', 'la'],
    ['rakkas', 'Rakkas', 400, 'Rakkas', 'la'],
    ['baloo', 'Baloo', 800, 'Baloo 2', 'ld'],
    ['modak', 'Modak', 400, 'Modak', 'ld'],
  ];
  const scriptOf = s =>
    /[\u0e00-\u0e7f]/.test(s)
      ? 't'
      : /[\u3040-\u30ff\u4e00-\u9fff]/.test(s)
        ? 'j'
        : /[\uac00-\ud7af\u1100-\u11ff]/.test(s)
          ? 'k'
          : /[\u0600-\u06ff]/.test(s)
            ? 'a'
            : /[\u0900-\u097f]/.test(s)
              ? 'd'
              : /[\u0400-\u04ff]/.test(s)
                ? 'c'
                : /[\u0370-\u03ff]/.test(s)
                  ? 'g'
                  : 'l';
  const forText = s => {
    const k = scriptOf(s),
      L = FONTS.filter(f => f[4].includes(k));
    return k == 'l'
      ? [...L.slice(0, 3), ...L.filter(f => !f[4].includes('t')), ...L.slice(3).filter(f => f[4].includes('t'))]
      : L;
  };
  const got = new Set();
  function fetchCss(L) {
    const need = L.filter(f => !got.has(f[0]));
    if (!need.length || typeof document == 'undefined') return;
    need.forEach(f => got.add(f[0]));
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href =
      'https://fonts.googleapis.com/css2?' +
      need.map(f => 'family=' + f[3].replace(/ /g, '+') + (f[2] != 400 ? ':wght@' + f[2] : '')).join('&') +
      '&display=swap';
    document.head.append(l);
    return new Promise(r => {
      l.onload = l.onerror = () => r();
      setTimeout(r, 4000);
    });
  }
  const O = { FONTS, scriptOf, forText, fetchCss, css: f => `${f[2]} 1em "${f[3]}","Noto Sans Thai",sans-serif` };
  if (typeof module != 'undefined' && module.exports) module.exports = O;
  else root.Letters = O;
})(typeof globalThis != 'undefined' ? globalThis : this);
