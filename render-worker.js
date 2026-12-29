// One job per worker. Termination also interrupts synchronous geometry and raster loops.
'use strict';
importScripts(
  'engine.js',
  'prints.js',
  'colour.js',
  'surface.js',
  'curves.js',
  'motifs.js',
  'fills.js',
  'objects.js',
  'stamps.js',
  'region.js',
  'fonts.js',
  'repeats.js',
  'wild.js',
  'friezes.js',
  'fair.js',
  'weave.js',
  'lead.js',
  'bend.js',
  'solids.js',
  'phase.js',
  'photo.js',
  'tiles.js',
  'figures.js',
  'instruments.js',
  'art.js',
  'idea-drum.js',
  'idea-metamorph.js',
  'idea-stereo.js',
  'idea-words.js',
  'atlas.js',
);
self.atlasLoud = true;
self.onmessage = ({ data: { q, l, region, im, tint, mesh, pal, bitmapOK, split } }) => {
  const { D, w, h, x0, y0, page } = region,
    R = Region.sampled(D, w, h, x0, y0, page);
  if (im) Atlas.album.set(q.img, { im, read: Picture.read(im) });
  if (tint) Atlas.album.set(q.tint, { im: tint, read: Picture.read(tint) });
  if (mesh) Atlas.album.set(q.mesh, { mesh });
  const solveOnly = /^(mini|txt|cloth|pic)$/.test(q.p.tex);
  postMessage({
    stage: { knot: 'Weaving strands…', morph: 'Fitting tiles…', stereo: 'Building depth…', words: 'Shaping letters…', drum: 'Settling waves…' }[
      q.f
    ],
  });
  let last = -1;
  const progress = fraction => {
    if (fraction - last < 0.01) return;
    last = fraction;
    postMessage({
      stage: {
        knot: 'Smoothing strands…',
        morph: 'Fitting tiles…',
        stereo: 'Matching dots…',
        words: 'Shaping letters…',
      }[q.f],
      fraction,
    });
  };
  const p = Atlas.make(q, R, { ...l, solveOnly, progress });
  if (p.pixels) {
    postMessage({ stage: 'Matching dots…' });
    const result = p.pixels(pal),
      contours = q.k === 'thing' || q.k === 'photo' ? p.rule : undefined;
    if (solveOnly) {
      const buffers = [result.u, result.glow, result.near].filter(Boolean).map(a => a.buffer);
      postMessage({ depthMap: result, contours }, buffers);
    } else {
      const { data, w, h } = result;
      const key = pal.join();
      if (bitmapOK && self.createImageBitmap) transfer();
      else sendBytes();
      function sendBytes() {
        postMessage({ raster: { data, w, h, key }, contours }, [data.buffer]);
      }
      async function transfer() {
        let bitmap;
        try {
          bitmap = await createImageBitmap(new ImageData(data, w, h));
          const scaleStamp = !!self.OffscreenCanvas && !split;
          if (scaleStamp) {
            // Wait for the fitted editor scale. Keep the original raster for SVG and zoom.
            self.onmessage = async ({ data: { scale } }) => {
              let source;
              try {
                source = await createImageBitmap(new ImageData(data, w, h));
                const layer = p.layers[0];
                Atlas.prepareStamp(layer, pal, scale, source);
                const sheet = layer.stamp.sheet.transferToImageBitmap();
                postMessage({ sheet, at: layer.stamp.at }, [sheet]);
              } catch {
                postMessage({ sheet: null });
              } finally {
                source?.close();
              }
            };
          }
          postMessage({ raster: { bitmap, w, h, key }, contours, scaleStamp }, [bitmap]);
        } catch {
          // Some browsers can create a bitmap but cannot transfer it.
          bitmap?.close();
          sendBytes();
        }
      }
    }
    return;
  }

  // Send vectors before painting populates non-cloneable Path2D caches.
  const { R: cut, part, ...vectors } = p;
  const sheet = cut === R ? null : { box: cut.box, rings: cut.rings, page: cut.page };
  // A single structured clone of a dense Morph can block the receiving
  // thread for hundreds of milliseconds. Keep item order and coordinates.
  for (const [index, layer] of vectors.layers.entries()) {
    const items = layer.items;
    if (!items || items.length < 512) continue;
    for (let i = 0; i < items.length; i += 128) postMessage({ index, items: items.slice(i, i + 128) });
    layer.items = [];
  }
  postMessage({ vectors, sheet });
};
