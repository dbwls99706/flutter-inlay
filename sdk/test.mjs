// Integration checks use the package exports, a DOM, real Skia pixels, Rattle
// WebAssembly, and a Worker thread for the general dissection path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { StrictMode, createElement as h, createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { createInlay } from 'flutter-inlay';
import { Inlay } from 'flutter-inlay/react';
import boot from '../test/studio.cjs';

assert.equal(typeof window, 'undefined');
const sample = {from: '/butterfly.svg', to: '/spark.svg'};
assert.equal(renderToString(h(Inlay, { ...sample, id:'ssr' })), '<div id="ssr"></div>');
process.env.PATHS = process.env.THREADS = '1';
const {w, d, errors} = boot('<div id="a"><span>Keep me</span></div><div id="b"></div><div id="app"></div>');
const files = new Map(['butterfly', 'spark'].map(name => [
  '/' + name + '.svg', readFileSync('docs/npm/' + name + '.svg', 'utf8')
]));
const requests = [];
let workerCount = 0, activeWorkers = 0;
class Worker extends w.Worker {
  constructor(url) { super(url); workerCount++; activeWorkers++; }
  terminate() {
    if (!this.released) activeWorkers--;
    this.released = true;
    return super.terminate();
  }
}
const { Blob: RealBlob } = globalThis;
Object.assign(globalThis, {
  window:w, document:d, DOMParser:w.DOMParser, XMLSerializer:w.XMLSerializer,
  Image:w.Image, Path2D:w.Path2D, URL:w.URL, Blob:w.Blob, Worker,
  fetch: async url => {
    const path = new URL(url).pathname;
    requests.push(path);
    return files.has(path) ? new Response(files.get(path)) : new Response('missing', { status:404 });
  }
});
let time = 0, seq = 0, reduced = false;
const frames = new Map();
w.matchMedia = () => ({matches: reduced});
w.requestAnimationFrame = f => { frames.set(++seq, f); return seq; };
w.cancelAnimationFrame = id => frames.delete(id);
function step(ms) {
  time += ms;
  for (const [id, fn] of Array.from(frames)) { frames.delete(id); fn(time); }
}
const snapshot = player => player.canvas.c.toBuffer('image/png');
const rect = (width, height, fill) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height +
  '"><rect width="100%" height="100%" fill="' + fill + '"/></svg>';
const black = rect(66,33,'#000000'), white = rect(44,44,'#ffffff');
const waitForWork = setInterval(() => {}, 5000);
try {
  const a = createInlay('#a', {...sample, duration:100, autoplay:false, label:'A butterfly'});
  const b = createInlay(d.querySelector('#b'), {
    from:new RealBlob([black]), to:new DOMParser().parseFromString(white,'image/svg+xml').documentElement,
    autoplay:false
  });
  await Promise.all([a.ready,b.ready]);
  assert.equal(a.pieceCount,24);
  assert.equal(a.canvas.getAttribute('aria-label'),'A butterfly');
  assert(a.fit.every(x => x > 99.9999));
  assert.equal(b.canvas.style.backgroundColor, 'rgb(244, 241, 233)');
  assert(b.fit.every(x => x > 99.99));
  assert(workerCount > 0);
  assert.equal(activeWorkers,0);
  const original = snapshot(a), stationary = snapshot(b);
  a.toggle(); step(0); step(45);
  assert.equal(a.progress,.45);
  assert.notDeepEqual(snapshot(a),original);
  a.toggle(); step(0); step(45);
  assert.equal(a.progress,0);
  assert.deepEqual(snapshot(a), original);
  assert(!a.playing);
  a.seek(.73); a.play(); step(0); step(100);
  assert.equal(a.progress,1);
  assert.notDeepEqual(snapshot(a), original);
  assert.deepEqual(snapshot(b),stationary);
  console.log('Two concurrent canvases, URLs, SVG element, Blob, 24 triangles, reversal, auto contrast PASS');
  a.destroy(); a.destroy(); b.destroy();
  assert.equal(d.querySelectorAll('canvas').length,0);
  assert.equal(d.querySelector('#a').textContent,'Keep me');
  assert.equal(frames.size,0);
  assert.throws(() => createInlay('#missing', sample), TypeError);
  assert.throws(() => createInlay('#b', {...sample, pieces: 4}), RangeError);
  const bad = createInlay('#b', {...sample, to:'/bad.svg'});
  await assert.rejects(bad.ready,/404/);
  const invalid = createInlay('#b', {from:'<fake/>', to:black});
  await assert.rejects(invalid.ready);
  assert.equal(d.querySelectorAll('canvas').length,0);
  const aborted = createInlay('#a', sample);
  aborted.destroy();
  await assert.rejects(aborted.ready,{name:'AbortError'});
  assert.equal(activeWorkers,0);
  console.log('Bad input, HTTP 404, abort, disposal PASS');
  reduced = true;
  globalThis.Worker = undefined;
  const c = createInlay('#a', {from:black, to:white, background:'transparent', color:'scene'});
  await c.ready;
  assert.equal(c.playing,false);
  assert.equal(c.canvas.style.backgroundColor,'transparent');
  c.toggle();
  assert.equal(c.progress,1);
  c.destroy();
  globalThis.Worker = Worker;
  reduced = false;
  const curve = readFileSync('examples/Heart.svg','utf8');
  const star = readFileSync('examples/Star.svg','utf8');
  const custom = createInlay('#b',{from:curve,to:star,loop:false,duration:200});
  await custom.ready;
  assert.equal(custom.pieceCount > 0,true);
  assert(custom.fit.every(x => x > 99.99));
  step(0); step(120); step(80);
  assert.equal(custom.progress,1);
  assert.equal(custom.playing,false);
  console.log('Reduced motion, scene colors, main thread fallback, custom SVGs PASS',custom.pieceCount);
  custom.destroy();
  const {createRoot} = await import('react-dom/client');
  const {flushSync} = await import('react-dom');
  const container = d.querySelector('#app'), root = createRoot(container);
  const ref = createRef();
  const callbacks = [], faults = [];
  const app = to => h(StrictMode, null, h(Inlay, {
    ...sample, to, ref, className:'hero', autoplay:false,
    onReady:p => callbacks.push(p), onError:e => faults.push(e)
  }));
  requests.length = 0;
  flushSync(() => root.render(app(sample.to)));
  const first = ref.current;
  await first.ready;
  assert.equal(first.pieceCount,24);
  assert.equal(callbacks.length,1);
  assert.equal(requests.length,2);
  flushSync(() => root.render(app(sample.to)));
  assert.equal(ref.current,first);
  flushSync(() => root.render(app(white)));
  assert.notEqual(ref.current,first);
  await ref.current.ready;
  assert.equal(container.querySelectorAll('.hero canvas').length,1);
  assert.equal(callbacks.length,2);
  assert.equal(first.canvas.isConnected,false);
  root.unmount();
  assert.equal(ref.current,null);
  assert.equal(d.querySelectorAll('canvas').length,0);
  assert.equal(frames.size,0);
  assert.equal(activeWorkers,0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(faults,[]);
  console.log('SSR, React StrictMode, stable rerender, prop changes and unmount PASS');
} finally {
  clearInterval(waitForWork);
  w.close();
}
