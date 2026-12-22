// Renders the sample photos. Usage: node render.mjs [--samples 350] [--only name] [--scale 1] [--rest 60] [--out ..]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(/[ =]/)));
const samples = +(args.samples ?? 350);
const scale = +(args.scale ?? 1);
const rest = +(args.rest ?? 60); // ms the graphics card is left alone after each sample
const out = resolve(here, args.out ?? '..');

const bundle = await build({
  entryPoints: [join(here, 'src/main.js')], bundle: true, format: 'iife', write: false, minify: true,
});

// CHROME_PATH, or a browser Playwright already downloaded, or installed Chrome.
function browserPath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const usual = chromium.executablePath();
  if (existsSync(usual)) return usual;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const names = existsSync(cache) ? readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse() : [];
  for (const n of names) {
    const base = join(cache, n, 'chrome-mac-arm64');
    for (const app of existsSync(base) ? readdirSync(base).filter((f) => f.endsWith('.app')) : []) {
      return join(base, app, 'Contents/MacOS', app.replace('.app', ''));
    }
  }
  return undefined;
}
/** Writes where the two valves really are in the photo just rendered. */
function record(name, { right, wrong }, order) {
  const path = join(out, 'scene.json');
  const scene = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { mark: null, checks: [] };
  const file = `${name}.jpg`;
  for (const [which, p] of Object.entries({ right, wrong })) {
    if (p?.hidden) throw new Error(`${file}: the ${which} valve is hidden from this camera`);
  }
  const at = (p) => (p ? { x: p.x, y: p.y } : null);
  if (name === 'mark') scene.mark = { file, spot: { ...at(right), r: right.wheel } };
  else scene.checks = [...scene.checks.filter((c) => c.file !== file), { file, right: at(right), wrong: at(wrong) }];
  const place = (c) => order.indexOf(c.file.replace('.jpg', ''));
  scene.checks = scene.checks.filter((c) => place(c) >= 0).sort((a, b) => place(a) - place(b));
  writeFileSync(path, `${JSON.stringify(scene, null, 2)}\n`);
}

const executablePath = browserPath();
const browser = await chromium.launch({
  executablePath, channel: executablePath ? undefined : 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => m.type() !== 'debug' && console.log(`  [page] ${m.text()}`));
  page.on('pageerror', (e) => console.error(`  [page] ${e.message}`));
  await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const all = await page.evaluate(() => window.shots());
  const names = all.filter((n) => !args.only || args.only.split(',').includes(n));
  mkdirSync(out, { recursive: true });
  for (const name of names) {
    const started = Date.now();
    const { png, points } = await page.evaluate(([n, s, k, r]) => window.shoot(n, s, k, r), [name, samples, scale, rest]);
    const file = join(out, `${name}.jpg`);
    await sharp(Buffer.from(png.split(',')[1], 'base64')).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toFile(file);
    record(name, points, all);
    console.log(name, `${((Date.now() - started) / 1000).toFixed(1)}s`, JSON.stringify(points));
  }
} finally {
  await browser.close();
}
