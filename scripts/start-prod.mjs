import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverEntry = path.join(root, 'server', 'dist', 'index.js');
const webIndex = path.join(root, 'web', 'dist', 'index.html');
const dbFile = path.join(root, 'data', 'englishbooks.db');
const mediaDir = path.join(root, 'media');

for (const [label, target, hint] of [
  ['后端编译产物', serverEntry, '请先运行 npm run build'],
  ['前端打包产物', webIndex, '请先运行 npm run build'],
  ['SQLite 数据库', dbFile, '请先运行 npm run import:books && npm run server:seed'],
  ['成品媒体目录', mediaDir, '请先运行 npm run archive:media'],
]) {
  if (!fs.existsSync(target)) {
    console.error(`[start:prod] 缺少${label} (${target})，${hint}`);
    process.exit(1);
  }
}

const port = process.env.PORT || '4100';
const ips = [];
for (const list of Object.values(os.networkInterfaces())) {
  for (const item of list || []) {
    if (item.family === 'IPv4' && !item.internal && !item.address.startsWith('198.18.')) {
      ips.push(item.address);
    }
  }
}

console.log(`[start:prod] Launching EnglishBooks single-port server (port ${port})...`);
console.log(`[start:prod] Local: http://127.0.0.1:${port}`);
for (const ip of ips) {
  console.log(`[start:prod] LAN:   http://${ip}:${port}`);
}

const child = spawn(process.execPath, [serverEntry], {
  cwd: path.join(root, 'server'),
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production' },
});

child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
