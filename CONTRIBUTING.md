# Contributing to Flutter Inlay

Thanks for working on Inlay. A useful change starts with a small SVG or a few characters that show the problem. Use artwork you can share publicly. Keep customer logos, private fonts and credentials out of issues and commits.

## Run the editor locally

The repository includes the WebAssembly binary in `dist/fold.wasm`. To edit the interface or geometry code, use Python 3.10 or newer and run these commands from the repository root.

```sh
python3 tools/pack.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [the local editor](http://127.0.0.1:8000/). You can also open `Flutter_Inlay.html` directly. Edit the files in `web/`, then rerun the packer and reload. The packer generates both copies. Commit the updated `docs/index.html` with your source changes so GitHub Pages serves the same editor you tested.

## Check a change

Use Node.js 24.15 or newer in the 24.x series. Install test dependencies from the lockfile once. The editor itself runs without Node.js.

```sh
npm ci --prefix test
python3 tools/check.py --quick
```

The quick checks exercise dark, light, mixed and translucent artwork, custom backgrounds, gradients and exported files. To test motion and the solver as well, run the full suite.

```sh
python3 tools/check.py
```

The runner rebuilds the editor and checks that its two copies match. It uses jsdom, a native canvas implementation and worker threads. The motion test samples 61 positions per transition and compares each piece with its original outline. Install a Korean font such as Noto Sans CJK KR for meaningful Hangul tests. Different fonts can produce different piece counts.

### Verify geometry independently

Use a Python virtual environment for Shapely. The following commands work on macOS and Linux.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'shapely>=2,<3'
.venv/bin/python tools/check.py --area
```

This runs the full suite, writes temporary scene data, and checks connectivity, overlap and intersection over union against the extracted polygon outlines. The runner removes the temporary files on exit.

### Compare performance

Run `node test/speed.cjs` after building. To compare an earlier build, pass its absolute HTML file path as the first argument. Repeat each run on the same machine with the same fonts. Report the median time to add the glyph, the piece count and the frame timings together.

## Before opening a pull request

- Try a black SVG on a transparent canvas. Switch to a custom background, export HTML and reopen it. Check that the foreground is still black and the background matches your choice.
- Use a keyboard to add a target and play the transition. Check the same flow at a narrow viewport width.
- Describe the visible change and list the checks you ran. For a geometry fix, include the input, piece count and measured fit. For a UI change, include a screenshot when it helps reproduce the behavior.
- Keep generated test captures and machine-specific settings out of the commit. Include third-party notices with any new dependency.

## Work on the npm package

Run `npm ci` from the repository root using Node.js 24.15+ and Python 3.10+. The root install includes React and TypeScript for testing. The packaged vanilla entry point has no runtime dependencies.

- `npm test` builds the package and runs its public API through SSR, React StrictMode, worker and main-thread execution, real canvas pixels, playback, invalid input and cleanup.
- `npm run build` assembles the solver and motion engine from `web/` and `sdk/`. Generated intermediate modules stay out of Git.
- `npm run pack:site` creates the versioned installation archive in `docs/npm/`. Check `npm pack --dry-run` for the file list. Install the tarball in a clean consumer project before release.
- Serve `docs/` over HTTP and open `/npm/` for the live integration demo. Keep the version, entry points, install command and demo URLs in sync. Use a new version for every release so existing tarball integrity hashes and deployed embeds stay valid.

React is an optional peer. The integration tests import the package through its public exports, so they run against the same minified modules that ship to consumers.
