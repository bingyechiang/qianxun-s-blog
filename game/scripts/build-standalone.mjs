// 把 public/ 打包成单文件 HTML（可直接双击打开，无需服务器）
import fs from 'node:fs';

const root = new URL('../public/', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

let engine = read('engine.js').replace(/^export\s+/gm, '');
let app = read('app.js').replace(/^import[\s\S]*?from '\.\/engine\.js';\s*/m, '');
app = app.replace(
  /const res = await fetch\('\.\/data\/countries\.json'\);\s*const data = await res\.json\(\);/,
  'const data = window.__DATA;'
);

const data = read('data/countries.json');
const css = read('style.css');
let html = read('index.html');

html = html
  .replace('<link rel="stylesheet" href="./style.css">', `<style>\n${css}\n</style>`)
  .replace(
    '<script type="module" src="./app.js"></script>',
    `<script>window.__DATA = ${data};</script>\n<script type="module">\n${engine}\n\n${app}\n</script>`
  );

fs.mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../dist/standalone.html', import.meta.url), html);
console.log('dist/standalone.html', (html.length / 1024).toFixed(0) + ' KB');
