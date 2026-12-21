import { build, transform } from 'esbuild';
import { readFile, writeFile, copyFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const dir = 'docs/npm/v' + pkg.version;
if (!/^\d+\.\d+\.\d+$/.test(pkg.version) || pkg.main !== './' + dir + '/index.js') {
  throw new Error('Align package version, exports, main, types and files before building.');
}
const target = 'es2022';
const source = await readFile('sdk/engine.js', 'utf8');
const workerLine = source.split('\n', 4).find(line => line.startsWith('const workerSource = '));
if (!workerLine) throw new Error('Missing worker code');
const worker = JSON.parse(workerLine.slice('const workerSource = '.length, -1));
const output = await transform(worker, { minify: true, target, format: 'iife' });
const engine = source.replace(workerLine, () => 'const workerSource = ' + JSON.stringify(output.code) + ';');
const result = await build({
  entryPoints: ['sdk/index.js'], outdir: dir,
  bundle: true, splitting: true, format: 'esm', platform: 'browser',
  target, minify: true, chunkNames: '[name]-[hash]', write: false,
  banner: { js: '/*! Flutter Inlay ' + pkg.version + ' | github.com/dbwls99706/flutter-inlay | Notices in licenses/ */' },
  plugins: [{ name: 'worker', setup(ctx) {
    ctx.onLoad({filter: /[/\\]sdk[/\\]engine\.js$/}, () => ({contents: engine, loader: 'js'}));
  }}]
});
// Keep earlier version directories available to existing Pages embeds.
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
for (const file of result.outputFiles) await writeFile(file.path, file.contents);
for (const file of ['index.d.ts', 'react.js', 'react.d.ts']) await copyFile(join('sdk', file), join(dir, file));
