import { readFileSync, writeFileSync } from 'node:fs';
const p = 'C:/Users/HP/makefun/radar-repo/dashboard/app.css';
const s = readFileSync(p, 'utf8');
const out = s.split('\n').filter((l) => l.trim() !== '').join('\n');
writeFileSync(p, out, { newline: '\n', encoding: 'utf8' });
console.log('was', Buffer.byteLength(s), 'now', Buffer.byteLength(out));
