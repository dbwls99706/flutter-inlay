const MAX_SVG_BYTES = 4 * 1024 * 1024;

function checkSize(size) {
  if (size > MAX_SVG_BYTES) throw new RangeError('Each SVG must be 4 MiB or smaller.');
}

async function sourceText(source, signal) {
  signal.throwIfAborted();
  if (source?.nodeType === 1 && source.localName === 'svg') {
    source = new XMLSerializer().serializeToString(source);
  }
  if (source && typeof source.text === 'function' && typeof source.size === 'number') {
    checkSize(source.size);
    return source.text();
  }
  if (typeof source !== 'string' && Object.prototype.toString.call(source) !== '[object URL]') {
    throw new TypeError('Pass an SVG URL, markup, SVG element or Blob.');
  }
  const value = String(source).trim();
  if (!value) throw new TypeError('An SVG source cannot be empty.');
  if (value.startsWith('<')) {
    checkSize(value.length);
    checkSize(new TextEncoder().encode(value).length);
    return value;
  }
  const url = new URL(value, document.baseURI);
  if (!['https:', 'http:', 'blob:', 'data:'].includes(url.protocol)) {
    throw new TypeError('Use HTTP(S), blob: or data: SVG URLs.');
  }
  const response = await fetch(url.href, { signal });
  if (!response.ok) throw new Error('SVG request failed (HTTP ' + response.status + ').');
  checkSize(Number(response.headers.get('content-length')));
  if (!response.body?.getReader) {
    const data = await response.blob();
    checkSize(data.size);
    return data.text();
  }
  const stream = response.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, text = '';
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      bytes += value.byteLength;
      checkSize(bytes);
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    stream.cancel().catch(() => {});
    throw error;
  } finally {
    stream.releaseLock();
  }
}

function optionsFor(input) {
  const opts = { duration: 1150, hold: 1800, autoplay: true, loop: true,
    background: 'auto', color: 'source', pieces: 'auto', respectReducedMotion: true };
  for (const [key, value] of Object.entries(input ?? {})) {
    if (value !== undefined && key !== '__proto__') opts[key] = value;
  }
  if (!opts.from || !opts.to) throw new TypeError('Both from and to are required.');
  if (!(Number.isFinite(opts.duration) && opts.duration > 0) ||
      !(Number.isFinite(opts.hold) && opts.hold >= 0)) {
    throw new RangeError('duration must be positive and hold must be nonnegative, in milliseconds.');
  }
  if (!['source', 'scene'].includes(opts.color)) throw new TypeError('Use source or scene for color.');
  if (opts.pieces !== 'auto' && (!Number.isInteger(opts.pieces) || opts.pieces < 6 || opts.pieces > 48)) {
    throw new RangeError('pieces must be auto or an integer from 6 to 48.');
  }
  return opts;
}

/** Mount an isolated canvas. Nothing touches the DOM until this function runs. */
export function createInlay(container, options) {
  const host = typeof container === 'string' ? document.querySelector(container) : container;
  if (host?.nodeType !== 1) throw new TypeError('The Inlay container was not found.');
  const opts = optionsFor(options);
  const doc = host.ownerDocument, view = doc.defaultView;
  const canvas = doc.createElement('canvas');
  canvas.width = 960;
  canvas.height = 470;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: 'auto', aspectRatio: '960 / 470' });
  if (opts.label) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', opts.label);
  } else {
    canvas.setAttribute('aria-hidden', 'true');
  }
  if (opts.background !== 'auto') {
    canvas.style.backgroundColor = opts.background;
    if (!canvas.style.backgroundColor) throw new TypeError('Use auto, transparent or a CSS background color.');
  }

  const aborter = new AbortController();
  const {signal} = aborter;
  const media = opts.respectReducedMotion && view.matchMedia?.('(prefers-reduced-motion: reduce)');
  let frame = null, timer = null, last = null, resize, observer, render;
  let count = 0, fit = null, at = 0, direction = 1, visible = true;
  let playing = Boolean(opts.autoplay && !media?.matches);
  let repeat = opts.loop, delay = playing && repeat ? opts.hold : 0;

  function cancel() {
    if (frame !== null) view.cancelAnimationFrame(frame);
    if (timer !== null) view.clearTimeout(timer);
    frame = timer = last = null;
  }
  function pause() {
    playing = false;
    delay = 0;
    cancel();
  }
  function schedule() {
    if (!playing || signal.aborted || !render || doc.hidden || !visible ||
        timer !== null || frame !== null) return;
    if (delay) {
      timer = view.setTimeout(() => {
        timer = null;
        delay = 0;
        schedule();
      }, delay);
      return;
    }
    frame = view.requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = null;
    if (last !== null) at = Math.max(0, Math.min(1, at + direction * (now - last) / opts.duration));
    last = now;
    render(at);
    if (at === (direction > 0 ? 1 : 0)) {
      last = null;
      direction *= -1;
      if (!repeat) return pause();
      delay = opts.hold;
    }
    schedule();
  }
  function run(loop) {
    cancel();
    delay = 0;
    repeat = loop;
    if (media?.matches) {
      controller.seek(direction > 0 ? 1 : 0);
      return;
    }
    playing = true;
    schedule();
  }
  function onVisibility() {
    cancel();
    schedule();
  }
  function onMotion() {
    if (media.matches && playing) controller.seek(at < .5 ? 0 : 1);
  }
  function drawSized() {
    if (!render || signal.aborted) return;
    const width = canvas.clientWidth || host.clientWidth || 960;
    const factor = Math.min(2, view.devicePixelRatio || 1);
    const pixels = Math.max(384, Math.min(1920, Math.ceil(width * factor / 96) * 96));
    if (canvas.width !== pixels) {
      canvas.width = pixels;
      canvas.height = Math.round(pixels * 470 / 960);
    }
    render(at);
  }
  function destroy() {
    if (signal.aborted) return;
    pause();
    aborter.abort();
    observer?.disconnect();
    resize?.disconnect();
    doc.removeEventListener('visibilitychange', onVisibility);
    media?.removeEventListener?.('change', onMotion);
    canvas.remove();
    canvas.width = canvas.height = 0;
    render = null;
  }

  let observed = false, ready;
  const controller = {
    get ready() { observed = true; return ready; },
    canvas,
    get playing() { return playing; },
    get progress() { return at; },
    get pieceCount() { return count; },
    get fit() { return fit; },
    play() { if (!signal.aborted && !playing) run(opts.loop); },
    pause, destroy,
    toggle() {
      if (signal.aborted) return;
      if (at === 0 || at === 1) direction = at === 0 ? 1 : -1;
      else if (playing) direction *= -1;
      else direction = at < .5 ? 1 : -1;
      run(false);
    },
    seek(position) {
      if (signal.aborted) return;
      if (!Number.isFinite(position)) throw new TypeError('Expected a finite progress value.');
      pause();
      at = Math.max(0, Math.min(1, position));
      if (at === 0 || at === 1) direction = at === 0 ? 1 : -1;
      render?.(at);
    }
  };

  async function init() {
    // A StrictMode mount/unmount pair must not start two expensive solves.
    await Promise.resolve();
    signal.throwIfAborted();
    const [from, to, { solve }, { createRenderer }] = await Promise.all([
      sourceText(opts.from, signal), sourceText(opts.to, signal),
      import('./engine.js'), import('./renderer.js')
    ]);
    signal.throwIfAborted();
    const result = await solve(from, to, signal, opts);
    signal.throwIfAborted();
    const { model, background } = result;
    if (!model.solid || !model.tiles.length) throw new Error('Unable to assemble these SVGs.');
    if (opts.background === 'auto') canvas.style.backgroundColor = background;
    count = model.tiles.length;
    fit = Object.freeze(model.metrics.map(m => m.iou));
    render = createRenderer(canvas, result, opts.color);
    drawSized();
    if (view.ResizeObserver) {
      resize = new view.ResizeObserver(drawSized);
      resize.observe(canvas);
    }
    if (view.IntersectionObserver) {
      observer = new view.IntersectionObserver(entries => {
        if (entries.length) visible = entries[entries.length - 1].isIntersecting;
        onVisibility();
      });
      observer.observe(canvas);
    }
    doc.addEventListener('visibilitychange', onVisibility);
    media?.addEventListener?.('change', onMotion);
    schedule();
    return controller;
  }

  host.appendChild(canvas);
  ready = init().catch(error => {
    destroy();
    throw error;
  });
  // destroy() is valid even if a caller never subscribes to ready.
  ready.catch(error => {
    if (!observed && error?.name !== 'AbortError') console.error('[flutter-inlay]', error);
  });
  return Object.freeze(controller);
}
