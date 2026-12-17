// Bundles src/main.js (+ three.js) and src/office.css into one self-contained HTML file.
// Usage: node scripts/build.mjs [--dev]
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const outFile = path.join(root, 'assets', 'office.html');

async function main() {
  const result = await build({
    entryPoints: [path.join(root, 'src', 'main.js')],
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: !dev,
    sourcemap: false,
    write: false,
    outdir: path.join(root, 'assets', '.build-tmp'),
    legalComments: 'none',
    logLevel: 'warning',
    define: { 'process.env.NODE_ENV': '"production"' },
  });

  let js = '';
  let css = '';
  for (const file of result.outputFiles) {
    if (file.path.endsWith('.js')) js = file.text;
    else if (file.path.endsWith('.css')) css = file.text;
  }
  if (!js) throw new Error('esbuild produced no JavaScript output');
  if (!css) {
    css = await readFile(path.join(root, 'src', 'office.css'), 'utf8');
  }

  // Inline-safety: a literal </script inside the bundle would terminate the script tag.
  js = js.replace(/<\/script/gi, '<\\/script');
  css = css.replace(/<\/style/gi, '<\\/style');

  const template = await readFile(path.join(root, 'src', 'template.html'), 'utf8');
  if (!template.includes('/*__CSS__*/') || !template.includes('/*__JS__*/')) {
    throw new Error('template.html is missing the /*__CSS__*/ or /*__JS__*/ marker');
  }
  const html = template.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);

  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, html, 'utf8');
  const info = await stat(outFile);
  console.log(`built assets/office.html  ${(info.size / 1024).toFixed(1)} kB  (js ${(js.length / 1024).toFixed(1)} kB, css ${(css.length / 1024).toFixed(1)} kB${dev ? ', dev' : ''})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
