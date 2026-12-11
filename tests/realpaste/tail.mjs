import { readFileSync } from 'node:fs';
const [id, from, len] = process.argv.slice(2);
let t = readFileSync(`test-results/realpaste/${id}.html`, 'utf8').replace(/ (id|data-toc-id)="[0-9a-f-]{36}"/g, '').replace(/(src="data:[^"]{30})[^"]+/g, '$1…').replace(/(<\/(p|h\d|li|ul|ol|tr|blockquote|pre|colgroup)>|<br ?\/?>)/g, '$1\n');
const i = from && from !== '0' ? t.indexOf(from) : 0;
console.log(t.slice(Math.max(0, i), Math.max(0, i) + Number(len || 5000)));
