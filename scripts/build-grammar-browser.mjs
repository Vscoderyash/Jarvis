import { build } from 'esbuild';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
await build({
  entryPoints: [resolve(root, 'packages/grammar/src/index.ts')],
  bundle: true,
  format: 'iife',
  globalName: 'JarvisGrammar',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  outfile: resolve(root, 'assets/jarvis-grammar.js'),
});
