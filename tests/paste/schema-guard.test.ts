import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { makeInstance, destroyInstance, type Instance } from './helpers';
/**
 * T6 guard: a node or mark type name that does not exist in the schema fails only at runtime and only on that code path
 * (the clipboard image handler inserted `{ type: 'image' }` into a schema whose node is `resizableImage`, so every image paste
 * silently failed). This test scans the source for content objects with a literal `type` and checks each name against the
 * real schema.
 */
const SRC = join(__dirname, '..', '..', 'src', 'editor');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
});
// Names that look like content types but are not ProseMirror schema names (DOM/event/ARIA/etc. `type:` options).
const NOT_SCHEMA = new Set(['text']);
let i: Instance;
beforeAll(() => { i = makeInstance(''); });
afterAll(() => destroyInstance(i));
describe('M. content types used in source exist in the schema', () => {
    const files = walk(SRC).filter((f) => /insertContent|setContent|chain\(\)|commands\./.test(readFileSync(f, 'utf8')));
    const found: { file: string; name: string }[] = [];
    for (const file of files) {
        const src = readFileSync(file, 'utf8');
        // `{ type: 'name', attrs` and `{ type: 'name', content` and `{ type: 'name' }` shapes of content objects.
        for (const m of src.matchAll(/\{\s*type:\s*'([A-Za-z]+)'\s*(?:,\s*(?:attrs|content|marks|text)\b|\})/g)) found.push({ file: file.replace(SRC, ''), name: m[1] });
    }
    it('M10 finds the content objects this guard is meant to check (self-test)', () => {
        expect(found.some((f) => f.name === 'resizableImage')).toBe(true);
    });
    it.each([...new Map(found.map((f) => [`${f.file}:${f.name}`, f])).values()].map((f) => [f.file, f.name]))('M11 %s uses existing type %s', (_file, name) => {
        if (NOT_SCHEMA.has(name)) return;
        expect(Boolean(i.editor.schema.nodes[name] || i.editor.schema.marks[name]), `unknown schema type "${name}"`).toBe(true);
    });
});
