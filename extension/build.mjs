import { cpSync, rmSync } from 'node:fs';
import * as esbuild from 'esbuild';

process.chdir(import.meta.dirname);
const watch = process.argv.includes('--watch');
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });

const common = {
  bundle: true, outdir: 'dist', target: 'chrome120', jsx: 'automatic', logLevel: 'info', minify: !watch, sourcemap: watch ? 'inline' : false,
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
};
const builds = [
  // Injected scripts must be single classic files.
  { ...common, format: 'iife', entryPoints: { content: 'src/content.ts', bridge: 'src/bridge.ts' } },
  { ...common, format: 'esm', entryPoints: { background: 'src/background.ts', panel: 'src/panel/main.tsx' } },
];
for (const b of builds) {
  if (watch) await (await esbuild.context(b)).watch();
  else await esbuild.build(b);
}
