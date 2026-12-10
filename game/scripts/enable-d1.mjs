#!/usr/bin/env node
/**
 * 一键启用 D1 云存档：
 *   1. 创建 D1 数据库
 *   2. 把 database_id 写回 wrangler.toml
 *   3. 远程建表
 * 需要先 `npx wrangler login`。
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const DB_NAME = 'qianxun-1936';

function run(cmd) {
  console.log('\n$ ' + cmd + '\n');
  return execSync(cmd, { stdio: 'inherit', encoding: 'utf8' });
}

console.log('→ 创建 D1 数据库…');
let out = '';
try {
  out = execSync(`npx wrangler d1 create ${DB_NAME}`, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] });
  process.stdout.write(out);
} catch (e) {
  out = String(e.stdout || '') + String(e.stderr || '');
  process.stdout.write(out);
}

const m = out.match(/database_id\s*=\s*"([0-9a-f-]{36})"/i);
if (!m) {
  console.error('\n✗ 没能从输出里解析到 database_id。');
  console.error('  如果提示已存在，请到 Cloudflare 控制台复制该数据库的 ID，手动填入 wrangler.toml。');
  process.exit(1);
}
const id = m[1];

let toml = readFileSync('wrangler.toml', 'utf8');
if (toml.includes('[[d1_databases]]')) {
  toml = toml.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${id}"`);
} else {
  toml += `\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "${DB_NAME}"\ndatabase_id = "${id}"\n`;
}
writeFileSync('wrangler.toml', toml);
console.log(`\n✓ database_id = ${id} 已写入 wrangler.toml`);

console.log('\n→ 远程建表…');
run(`npx wrangler d1 execute ${DB_NAME} --remote --file=./schema.sql`);

console.log('\n✓ 完成。执行 npm run deploy 重新部署即可启用云存档。');
