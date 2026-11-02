import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(__dirname, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(__dirname, 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: path.join(dist, 'index.js'),
  packages: 'external',
  alias: {
    '@shared': path.join(__dirname, '../../packages/shared'),
  },
  sourcemap: true,
  logLevel: 'info',
});

cpSync(path.join(__dirname, 'src/db/migrations'), path.join(dist, 'migrations'), {
  recursive: true,
});

console.log('Backend build complete → dist/index.js');
