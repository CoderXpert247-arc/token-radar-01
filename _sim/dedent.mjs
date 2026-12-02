import { readFileSync, writeFileSync } from 'node:fs';
const f = new URL('../dashboard/app.js', import.meta.url);
const before = readFileSync(f, 'utf8');
const after = before.split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n');
writeFileSync(f, after);
console.log('app.js', before.length, '->', after.length, 'saved', before.length - after.length);
