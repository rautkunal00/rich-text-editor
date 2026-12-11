import { readFileSync, writeFileSync } from 'node:fs';
const [id, ...needles] = process.argv.slice(2);
const j = JSON.parse(readFileSync(`test-results/realpaste/${id}.clip.json`, 'utf8').replace(/^\uFEFF/, ''));
const h = j['HTML Format'] || '';
writeFileSync(`test-results/realpaste/${id}.raw.html`, h);
console.log('formats:', j.formats.join(','));
for (const n of needles) { const [s, b = 600, a = 600] = n.split('@'); const i = h.indexOf(s); console.log('=====', s, i); if (i >= 0) console.log(h.slice(Math.max(0, i - +b), i + +a)); }
