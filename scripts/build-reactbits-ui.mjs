import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('assets', { recursive: true });
await build({
  entryPoints: ['src/ui/react-bits/JarvisStarterCards.jsx'],
  outfile: 'assets/jarvis-reactbits.js',
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline'
});
