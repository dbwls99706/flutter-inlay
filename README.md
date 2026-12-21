<h1 align="center">Flutter Inlay</h1>
<p align="center"><strong>Cut a butterfly into 24 triangles. Watch them build a star.</strong><br>
A browser editor for turning your artwork into shapes, words and interactive buttons.</p>

<p align="center">
  <a href="https://dbwls99706.github.io/flutter-inlay/"><strong>Open the editor ↗</strong></a> ·
  <a href="https://dbwls99706.github.io/flutter-inlay/npm/">React &amp; JavaScript ↗</a> ·
  <a href="https://dbwls99706.github.io/flutter-inlay/motion.svg">Watch the exported SVG</a> ·
  <a href="./README.ko.md">한국어 가이드</a>
</p>

<a href="https://dbwls99706.github.io/flutter-inlay/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/still.svg">
    <img src="./assets/flight.svg" width="100%" alt="An orange butterfly on the left. Its 24 triangles rotate and travel in the middle. The same triangles form a hollow eight-pointed star on the right.">
  </picture>
</a>

Inlay cuts one set of pieces for the whole sequence. In the default mode each piece keeps its outline as it moves and rotates. Scrub the timeline and follow a single triangle from one wing to the tip of the star.

The [editor](https://dbwls99706.github.io/flutter-inlay/) runs in your browser. Your artwork and fonts stay on your device. To work offline, [download the single HTML file](https://github.com/dbwls99706/flutter-inlay/raw/refs/heads/main/docs/index.html) and open it in a browser.

## Two SVGs on your own site

[Try the package and copy the code](https://dbwls99706.github.io/flutter-inlay/npm/) · [React example](./examples/react/App.jsx) · [Plain HTML](./examples/vanilla/index.html) · [TypeScript API](./sdk/index.d.ts)

Put [butterfly.svg](./docs/npm/butterfly.svg) and [spark.svg](./docs/npm/spark.svg) in your public directory or substitute two URLs of your own. Install the versioned npm archive hosted on GitHub Pages. This release is distributed by URL.

```sh
npm install https://dbwls99706.github.io/flutter-inlay/npm/flutter-inlay-0.1.0.tgz
```

### React 18 or later

```jsx
import { Inlay } from 'flutter-inlay/react'

export default function Hero() {
  return <Inlay from="/butterfly.svg" to="/spark.svg" />
}
```

The component accepts standard div styling, a controller `ref`, `onReady(player)` and `onError(error)`. The animation starts on the client. Set `autoplay={false}` and call `ref.current?.toggle()` from a button for a one-way transition. React cleans up on unmount. In Next.js, put event callbacks and refs in a client component.

### Vanilla JavaScript

Add `<div id="hero"></div>` to the page. In a project with a bundler, import the dependency-free core.

```js
import { createInlay } from 'flutter-inlay'

const hero = createInlay('#hero', {
  from: '/butterfly.svg',
  to: '/spark.svg'
})
```

Use `await hero.ready` to handle loading errors and inspect `hero.pieceCount` or `hero.fit`. Call `hero.pause()`, `hero.play()`, `hero.toggle()` or `hero.seek(0.5)` to control playback. When removing the section in a single-page app, call `hero.destroy()` to cancel outstanding work and release the canvas.

### Plain HTML without a build step

```html
<div id="hero"></div>
<script type="module">
  import { createInlay } from 'https://dbwls99706.github.io/flutter-inlay/npm/v0.1.0/index.js'
  createInlay('#hero', { from: '/butterfly.svg', to: '/spark.svg' })
</script>
```

### Options shared by both APIs

| Option | Default | What it does |
| --- | --- | --- |
| `from`, `to` | Required | URL string, URL object, SVG markup, SVG element, File or Blob. Maximum 4 MiB per SVG. |
| `duration`, `hold` | `1150`, `1800` | Milliseconds per movement and pause between shapes. |
| `autoplay`, `loop` | `true`, `true` | Play automatically and alternate between the shapes. |
| `pieces` | `'auto'` | Choose a layout by fit and piece count. A fixed 6 to 48 can sacrifice coverage. |
| `background` | `'auto'` | Use contrast scoring, `'transparent'` or a CSS color. |
| `color` | `'source'` | Carry original pixels or use `'scene'` for color interpolation per piece. |
| `stripBackground` | `false` | Remove a contiguous solid margin on both images. |
| `respectReducedMotion` | `true` | Disable autoplay and jump directly to the other shape on manual play if reduced motion is set. |
| `label` | Omitted | Give meaningful artwork an accessible name. Decorative canvases are hidden from screen readers. |

The player loads its solver on demand and renders into a responsive canvas. It pauses work while the page is hidden or the canvas is offscreen. SVGs need a viewBox or dimensions. Use standalone artwork with outlined text. Remote servers must allow CORS. Serve over HTTP(S). On sites with a Content Security Policy, allow the chosen module and SVG origins, Blob images, WebAssembly compilation and Blob workers for background calculation. If workers are unavailable the solver runs on the main thread. Complex shapes can cost more time and memory.

## Try it in 30 seconds

| Try | In the editor |
| --- | --- |
| Follow one piece | Open **예제 → 팔각별**, turn on **조각 추적** and drag the timeline. Use **펼쳐 보기** to stop mid-flight. |
| Test a black logo | Pick the black fish under **시작 모양**. With **배경 → 자동**, the canvas turns ivory and the fish stays black. |
| Assemble a word | Choose **예제 → 고딕 봄** or type into **다음 모양 → 글자**. Press <kbd>Enter</kbd> to add a scene. |
| Use your own artwork | Drop two SVG files into **시작 모양** together. Add another file, a sketch or text under **다음 모양**. |

Start with [BlackFish.svg](./examples/BlackFish.svg) and [Heart.svg](./examples/Heart.svg) or browse the [sample files](./examples/). SVG, PNG and WebP inputs work best with a transparent background. For a solid margin, try **단색 배경 제거**.

### Keep the ink, choose the paper

With **원본 색·무늬** selected, every piece carries its source texture. **자동** samples the visible pixels, accounts for transparency and scores three backgrounds by contrast. A dark logo gets a light canvas. For mixed black and white artwork, gray can keep both visible.

Pick a swatch, open the color picker or paste a hex value to lock the background while changing artwork. **대비 낮음** flags a low-contrast choice. Press **자동** to resume automatic selection. Switch to **장면별 색상** if you want the colors to change between scenes.

## Put it on a website

Open **내보내기** and choose an output.

| File | Use it for | What's inside |
| --- | --- | --- |
| [Animated SVG](./docs/motion.svg) | A looping logo or hero | Script-free SVG transform animation. Choose **자유 변신 → 이동과 회전** with at least two scenes. |
| Current scene SVG | A still illustration | Piece outlines and the current pose. Both SVG formats are transparent unless you check **SVG에 배경 포함**. Textures may be embedded as PNG. |
| [HTML widget](./examples/Showcase.html) | A clickable animation or button UI | A self-contained player with the selected background and optional playback controls. |

For a landing page, save a still at the first scene and an animation. Serve both files alongside your page. This example keeps the still for visitors who prefer reduced motion.

```html
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="logo-still.svg">
  <img src="logo-motion.svg" width="480" height="235"
       alt="A butterfly folds into an eight-pointed star">
</picture>
```

For a click-driven sequence, export a free-form HTML widget and embed it in a same-origin iframe.

```html
<iframe id="inlay" src="Showcase.html" title="Butterfly animation"
        width="480" height="270" style="max-width:100%;border:0"></iframe>
<button type="button" id="advance">Next shape</button>
<script>
  const frame = document.getElementById('inlay')
  document.getElementById('advance').onclick = () => {
    frame.contentWindow.FlutterFlow?.next()
  }
</script>
```

The free-form player exposes `go(index)`, `next()`, `previous()`, `seek(fraction)`, `play()`, `pause()`, `index` and `length` on `window.FlutterFlow`. Indices start at zero. The seek range is 0 to 1.

## How the cut works

1. [Read the artwork](./web/raster.js). The editor extracts outlines, normalizes filled areas and keeps source colors separately. Equal area lets the same pieces cover both silhouettes.
2. [Find a dissection](./web/dissect.js). The geometry code compares candidate layouts. [Rattle](https://github.com/anthropics/rattle) code in [src/main.rt](./src/main.rt), compiled using [rattle-wasm](https://github.com/mikamika06/rattle-wasm), handles allocation, shape matching and translation searches for rotated masks.
3. [Move the pieces](./web/motion.js). The player interpolates positions and angles. The [SVG exporter](./web/animated.js) samples that motion and writes translation and rotation tracks.

**How many pieces?** Automatic mode favors fewer pieces among the layouts it finds. The butterfly demo uses 24. In one test run the same butterfly took 67 pieces for `봄` and 153 for `먹결`. Curves, holes, font choice and extra scenes can push the count into the hundreds or more. A fixed budget can leave gaps or protrusions.

**What does 100% mean?** The fit score measures intersection over union against the extracted, equal-area polygons at each destination. Curve approximation, font rasterization and display rounding affect the result. A perfect displayed score can still differ from the original SVG pixels. The search does not prove a global minimum.

## Build and test

The repository includes [fold.wasm](./dist/fold.wasm). Python 3.10+ is enough to bundle the editor.

```sh
python3 tools/pack.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://127.0.0.1:8000/). Edit [web/](./web/), then repack. The packer writes identical copies to `Flutter_Inlay.html` and `docs/index.html`. GitHub Pages serves `main` from `/docs`.

```sh
npm ci --prefix test
python3 tools/check.py
node test/showcase.cjs
```

The suite checks colors, background selection, exports, undo and redo, and piece outlines at 61 points per transition. The last command regenerates the artwork above and both export samples. See [Contributing](./CONTRIBUTING.md) for Node.js versions, independent polygon checks and performance tests.

[Report a reproducible issue](https://github.com/dbwls99706/flutter-inlay/issues) · [Rattle and runtime notices](./licenses/THIRD_PARTY.txt) · [Geometry library notices](./licenses/geometry.txt)
