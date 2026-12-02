import { readFileSync } from 'node:fs';
const s = readFileSync('out/data.js', 'utf8');
const i = s.indexOf('"terms"');
console.log(s.slice(i, i + 800));
