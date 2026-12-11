import { readFileSync } from 'node:fs';
const [id, max] = process.argv.slice(2);
let t = readFileSync(`test-results/realpaste/${id}.html`, 'utf8');
t = t.replace(/ (id|data-toc-id)="[0-9a-f-]{36}"/g, '').replace(/(<\/(p|h\d|li|ul|ol|table|tr|blockquote|pre|colgroup)>|<br ?\/?>)/g, '$1\n').replace(/(src="data:image\/[a-z+]+;base64,)[^"]{20,}/g, '$1…');
const out = t.slice(0, Number(max || 6000));
console.log(out + (t.length > out.length ? `\n…[+${t.length - out.length}]` : ''));
