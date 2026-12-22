import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';

const out = 'static/app/build';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await build({
  entryPoints: ['ui/main.js', 'ui/worker.js'],
  outdir: out,
  bundle: true,
  minify: true,
  format: 'esm',
  splitting: true,
  target: 'es2022',
  loader: { '.jpg': 'binary' },
  // OpenCV mentions these only on its Node path, which browsers never take.
  external: ['fs', 'path', 'crypto'],
});
await cp('ui/index.html', `${out}/index.html`);
await cp('ui/styles.css', `${out}/styles.css`);
await cp('ui/icon.svg', `${out}/icon.svg`);
