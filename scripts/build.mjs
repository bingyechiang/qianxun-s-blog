// 把 src/ 打包成根目录的单文件 index.html（可直接双击，也可静态托管）
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = await esbuild.build({
  entryPoints: [path.join(root, 'src/app.js')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
});
const js = out.outputFiles[0].text;
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const data = fs.readFileSync(path.join(root, 'data/countries.json'), 'utf8');
let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');

html = html
  .replace('<link rel="stylesheet" href="./style.css">', `<style>\n${css}\n</style>`)
  .replace(
    '<script type="module" src="./app.js"></script>',
    `<script>window.__DATA=${data};</script>\n<script>\n${js}\n</script>`
  );

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
