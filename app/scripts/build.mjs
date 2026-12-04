// Build the app (D040).
//   node scripts/build.mjs            development build into web/ (web/dist/app.js, web/vendor/)
//   node scripts/build.mjs --release  self-contained, minified site into release/, ready to copy to a web server
// Both copy MathLive's stylesheet and fonts into vendor/, so the page never refers to node_modules.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { buildHelp } from './help.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MATHLIVE = resolve(APP, 'node_modules/mathlive');
const release = process.argv.includes('--release');

function copyVendor(outDir) {
  const vendor = resolve(outDir, 'vendor');
  rmSync(vendor, { recursive: true, force: true });
  mkdirSync(vendor, { recursive: true });
  cpSync(resolve(MATHLIVE, 'mathlive-static.css'), resolve(vendor, 'mathlive-static.css'));
  cpSync(resolve(MATHLIVE, 'fonts'), resolve(vendor, 'fonts'), { recursive: true });
}

if (!release) {
  await esbuild.build({ entryPoints: [resolve(APP, 'src/main.ts')], bundle: true, format: 'esm',
    outfile: resolve(APP, 'web/dist/app.js'), logLevel: 'warning' });
  copyVendor(resolve(APP, 'web'));
  buildHelp(resolve(APP, 'help-src'), resolve(APP, 'web')); // the help notebooks (D042)
} else {
  const out = resolve(APP, 'release');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(resolve(out, 'dist'), { recursive: true });
  const result = await esbuild.build({ entryPoints: [resolve(APP, 'src/main.ts')], bundle: true, format: 'esm',
    minify: true, write: false, legalComments: 'external', outdir: resolve(out, 'dist'), logLevel: 'warning' });
  // The script's name carries a hash of its contents, so browsers may cache it forever while index.html,
  // which is never cached long, always names the current build.
  let scriptName = '';
  for (const file of result.outputFiles) {
    if (file.path.endsWith('.js')) {
      scriptName = `app.${createHash('sha256').update(file.contents).digest('hex').slice(0, 10)}.js`;
      writeFileSync(resolve(out, 'dist', scriptName), file.contents);
    } else {
      writeFileSync(resolve(out, 'dist/THIRD-PARTY-LICENSES.txt'), file.contents); // bundled libraries' license comments
    }
  }
  const html = readFileSync(resolve(APP, 'web/index.html'), 'utf8');
  if (!html.includes('src="dist/app.js"')) throw new Error('index.html no longer loads dist/app.js');
  writeFileSync(resolve(out, 'index.html'), html.replace('src="dist/app.js"', `src="dist/${scriptName}"`));
  copyVendor(out);
  buildHelp(resolve(APP, 'help-src'), out); // the help notebooks (D042)
  cpSync(resolve(APP, 'web/brand'), resolve(out, 'brand'), { recursive: true });
  cpSync(resolve(APP, '../LICENSE'), resolve(out, 'LICENSE.txt'));
  console.log(`release/ built: dist/${scriptName}`);
}
