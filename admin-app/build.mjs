import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

// Reutiliza el panel, sin empaquetar la tienda ni ejecutar JavaScript de CDNs.
const original = await readFile('../admin/index.html', 'utf8');
const inline = [...original.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (inline.length !== 1) throw new Error('Revisar la estructura de scripts del panel');
const html = original
  .replace(/^[ \t]*<(?:link|script) [^>]*(?:src|href)="https:\/\/[^"]+"[^>]*>(?:<\/script>)?\s*$/gm, '')
  .replace('../styles.css', './styles.css')
  .replace('</head>', '<link rel="stylesheet" href="./vendor.css"><script src="./vendor.js"></script></head>')
  .replace(inline[0][0], '<script src="./panel.js"></script>');
if (/<script[^>]+src="https?:/i.test(html)) throw new Error('El panel contiene scripts remotos');
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await Promise.all([
  writeFile('dist/index.html', html),
  writeFile('dist/panel.js', inline[0][1]),
  copyFile('../styles.css', 'dist/styles.css'),
  copyFile('../admin/historial.js', 'dist/historial.js'),
  copyFile('node_modules/@fontsource-variable/inter/LICENSE', 'dist/Inter-LICENSE.txt'),
  copyFile('node_modules/@fortawesome/fontawesome-free/LICENSE.txt', 'dist/FontAwesome-LICENSE.txt')
]);
await build({
  entryPoints: ['vendor.js'], bundle: true, platform: 'browser',
  outfile: 'dist/vendor.js', minify: true, target: 'es2020',
  loader: { '.woff2': 'file', '.ttf': 'file' }, legalComments: 'external'
});
