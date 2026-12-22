// Builds the small WebAssembly matcher into engine/hamming/wasm.js. Run after changing match.ts:
//   node engine/hamming/build.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname;
const out = join(mkdtempSync(join(tmpdir(), 'hamming-')), 'match.wasm');
execFileSync('npx', ['asc', join(here, 'match.ts'), '-O3', '--runtime', 'stub', '--enable', 'simd', '--noAssert', '-o', out], { stdio: 'inherit' });
const bytes = readFileSync(out);
writeFileSync(join(here, 'wasm.js'), `// Built from match.ts by build.mjs. Do not edit.\nexport default '${bytes.toString('base64')}';\n`);
console.log(`${bytes.length} bytes`);
