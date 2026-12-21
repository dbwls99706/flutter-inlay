// This adapter is built together with the editor's geometry functions.
// A compiled WebAssembly.Module is immutable. Each execution gets fresh memory.
let modulePromise;
function compiledModule() {
  if (!modulePromise) {
    const bytes = Uint8Array.from(atob(wasmData), c => c.charCodeAt(0));
    modulePromise = WebAssembly.compile(bytes).catch(error => {
      modulePromise = undefined;
      throw error;
    });
  }
  return modulePromise;
}

function checkAbort(signal) {
  if (signal?.aborted) throw signal.reason || new DOMException('Inlay cancelled', 'AbortError');
}

async function compute(mod, inputs, goal, signal) {
  checkAbort(signal);
  if (typeof Worker === 'function') {
    let worker, url, cancel;
    try {
      url = URL.createObjectURL(new Blob([workerSource], {type: 'text/javascript'}));
      worker = new Worker(url);
      const response = await new Promise((resolve, reject) => {
        cancel = () => reject(new DOMException('Inlay cancelled', 'AbortError'));
        signal?.addEventListener('abort', cancel, {once: true});
        worker.onmessage = ({data}) => resolve(data);
        worker.onerror = event => {
          event.preventDefault();
          resolve(null);
        };
        worker.onmessageerror = () => resolve(null);
        worker.postMessage([mod, inputs, goal]);
      });
      if (response?.error) throw new Error(response.error);
      if (response) return response.result;
    } catch (error) {
      // Some hosts disallow blob workers or cross-realm module cloning.
      checkAbort(signal);
      if (worker && error.name !== 'DataCloneError' && error.name !== 'SecurityError') throw error;
    } finally {
      if (cancel) signal?.removeEventListener('abort', cancel);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
    }
  }

  // No Worker support. Yield at the solver's existing progress boundaries.
  return optimize(mod, inputs, goal, async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
    checkAbort(signal);
  });
}

// Preserve the original precision of paths that already form a triangle
// dissection. General polygon clipping quantizes these corners and can turn
// a shared edge into several almost-collinear vertices.
function triangles(art) {
  if (art.strip || !art.safe || /display=|visibility=/i.test(art.safe)) return;
  const root = new DOMParser().parseFromString(art.safe, 'image/svg+xml').documentElement;
  if (!root.children.length || root.children.length > 48 ||
      root.querySelector('[transform],[stroke],[opacity],[fill-opacity],[style],[filter],[mask],[clip-path]') ||
      ['transform', 'stroke', 'opacity', 'fill-opacity', 'filter', 'mask', 'clip-path'].some(k => root.hasAttribute(k))) return;
  const [x, y, w, h] = root.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number);
  const rings = [], fills = [];
  for (const p of root.children) {
    if (p.localName !== 'path' || !/^#[0-9a-f]{6}$/i.test(p.getAttribute('fill'))) return;
    const d = p.getAttribute('d') || '';
    if (/[^mMlLhHvVzZeE.,+\d\s-]/.test(d)) return;
    const paths = flatten(d, 'scale(1)');
    if (paths.length !== 1 || paths[0].length !== 3) return;
    const [r] = paths;
    if (r.some(([a,b]) => a < x || a > x+w || b < y || b > y+h)) return;
    if (areaOf(r) < 0) r.reverse();
    if (!(areaOf(r) > 0)) return;
    rings.push(r);
    fills.push(p.getAttribute('fill'));
  }
  const b = boundsOf(rings), k = 1000 / Math.max(b.w, b.h);
  const centered = mapLoops(rings, ([a,c]) => [(a-b.x)*k, (c-b.y)*k]);
  for (let i = 0; i < centered.length; i++) {
    for (let j = 0; j < i; j++) {
      if (exArea(exIntersection(centered[i], centered[j])) > 1e-6) return;
    }
  }
  const scale = Math.sqrt(1e5 / massOf(centered));
  const normalized = mapLoops(centered, ([a,c]) => [a*scale, c*scale]);
  return {
    geometry: centered.map(r => [r]), fills,
    input: {natural: normalized.map(r => [r]), rings: normalized,
            box: boundsOf(normalized), area: massOf(normalized)}
  };
}

async function readArt(svg, strip, signal) {
  checkAbort(signal);
  const safe = normalizeSvg(svg.trim());
  const url = URL.createObjectURL(new Blob([safe], {type: 'image/svg+xml;charset=utf-8'}));
  const image = new Image();
  let cancel;
  try {
    await new Promise((resolve, reject) => {
      cancel = () => reject(new DOMException('Inlay cancelled', 'AbortError'));
      signal?.addEventListener('abort', cancel, {once: true});
      image.onload = resolve;
      image.onerror = () => reject(new Error('Could not decode this SVG. Check the markup and image policy.'));
      image.src = url;
    });
  } finally {
    if (cancel) signal?.removeEventListener('abort', cancel);
    image.onload = image.onerror = signal?.aborted ? () => {} : null;
    URL.revokeObjectURL(url);
  }
  checkAbort(signal);
  const {naturalWidth: width, naturalHeight: height} = image;
  if (!(width * height > 0) || width * height > 3000000) {
    throw new Error('Invalid SVG dimensions.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(image, 0, 0);
  const art = rasterCanvas(canvas, strip, safe);
  checkAbort(signal);
  if (!strip && !/<(?:style|image|use|defs|text)\b|opacity|stroke|style=/i.test(svg)) {
    const shapes = new DOMParser().parseFromString(art.safe, 'image/svg+xml')
      .querySelectorAll('rect,polygon,path,ellipse,circle,polyline');
    if (shapes.length === 1) {
      const fill = shapes[0].getAttribute('fill');
      if (/^#[a-f0-9]{6}$/i.test(fill)) art.flat = fill;
    }
  }
  return art;
}

export async function solve(from, to, signal, options = {}) {
  checkAbort(signal);
  const n = options.pieces ?? 'auto';
  if (n !== 'auto' && (!Number.isInteger(n) || n < 6 || n > 48)) {
    throw new RangeError('pieces must be "auto" or an integer from 6 to 48');
  }
  const goal = {exactCut: true, auto: n === 'auto', n: n === 'auto' ? 24 : n};
  const [mod, ...arts] = await Promise.all([
    compiledModule(),
    readArt(from, !!options.stripBackground, signal),
    readArt(to, !!options.stripBackground, signal)
  ]);
  checkAbort(signal);
  let inputs, result;
  const panes = arts.map(art => {
    try { return triangles(art); }
    catch { return undefined; } // Fall back to the complete SVG reader.
  });
  if (panes.every(Boolean) && panes[0].fills.length === panes[1].fills.length &&
      (goal.auto || goal.n === panes[0].fills.length)) {
    const raw = panes.map(p => p.input);
    const match = wholePieces(mod, raw, panes[0].fills.length);
    if (match && match.metrics.every(m => m.iou > 99.9999 && m.overlap < .0001)) {
      result = match;
      inputs = raw;
      arts.forEach((a, i) => Object.assign(a, {geometry: panes[i].geometry, fills: panes[i].fills, nominal: true}));
    }
  }
  if (!result) {
    inputs = arts.map(exInput);
    result = await compute(mod, inputs, goal, signal);
  }
  checkAbort(signal);
  const model = makeModel(arts, inputs, result, goal);
  const background = suggestedBackground(options.color === 'scene' ? arts : [arts[0]]);
  return {model, background, image: arts[0].texture};
}
