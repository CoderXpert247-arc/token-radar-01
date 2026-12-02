import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync('out/dossier.json', 'utf8'));
const t = typeof d.text === 'string' ? d.text : JSON.stringify(d.text);
const buf = Buffer.byteLength(t, 'utf8');
console.log('dossier text bytes:', buf, 'margin:', 65536 - buf);
const m = t.match(/\[Cut at[^\]]*\]/g);
console.log('cut markers:', m ? m.join(' | ') : 'none');
console.log('ends with:', JSON.stringify(t.slice(-120)));
