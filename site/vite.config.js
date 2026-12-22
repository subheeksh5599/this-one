import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import { arrange, fill } from './src/fill.js';

const root = import.meta.dirname;
// SCENE points at another folder while working on the page. The published page uses ../samples.
const folder = resolve(root, process.env.SCENE ?? '../samples');

// Where the page will be published, for example https://example.com/this-one. Link previews need it.
const address = process.env.SITE_URL;

const opencv = createRequire(import.meta.url).resolve('@techstark/opencv-js');
const engineSize = `${Math.round(gzipSync(readFileSync(opencv)).length / 1e6)}\u00a0MB`;

const results = () => JSON.parse(readFileSync(resolve(root, '../bench/results/latest.json'), 'utf8'));

/** Height of a JPEG, from its first frame header. */
function jpegHeight(bytes) {
  let at = 2;
  while (at < bytes.length) {
    const kind = bytes[at + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return bytes.readUInt16BE(at + 5);
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error('Not a JPEG');
}

/** Serves the shared sample photos without keeping a second copy of them in git. */
function sample() {
  const read = () => {
    const scene = arrange(JSON.parse(readFileSync(resolve(folder, 'scene.json'), 'utf8')));
    for (const photo of [scene.mark, ...scene.checks]) photo.height = jpegHeight(readFileSync(resolve(folder, photo.file)));
    return { ...scene, engineSize, address };
  };
  const files = (scene) => [scene.mark.file, ...scene.checks.map((c) => c.file)];
  return {
    name: 'sample-scene',
    resolveId: (id) => (id === 'virtual:scene' ? '\0scene' : undefined),
    load: (id) => (id === '\0scene' ? `export default ${JSON.stringify(read())}` : undefined),
    transformIndexHtml: { order: 'pre', handler: (html) => fill(html, read(), results()) },
    configureServer(server) {
      server.middlewares.use('/sample/', (req, res, next) => {
        const name = req.url.slice(1).split('?')[0];
        if (!files(read()).includes(name)) return next();
        res.setHeader('Content-Type', 'image/jpeg');
        res.end(readFileSync(resolve(folder, name)));
      });
    },
    generateBundle() {
      if (!address) this.warn('SITE_URL is not set, so link previews will have no picture on most sites.');
      for (const name of files(read())) {
        this.emitFile({ type: 'asset', fileName: `sample/${name}`, source: readFileSync(resolve(folder, name)) });
      }
    },
  };
}

export default defineConfig({
  root,
  base: './',
  plugins: [sample()],
  worker: { format: 'es' },
  server: { fs: { allow: ['..'] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 12000, // OpenCV, loaded only when a visitor starts the check
  },
});
