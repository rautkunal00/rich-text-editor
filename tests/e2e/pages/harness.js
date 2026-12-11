// Shared page script for the e2e suites (external file: the host CSP allows no inline script).
// Loads the built editor, wires every <wolken-rich-text-editor> on the page, records callbacks and exposes
// window.__harness for the tests. Works for the iframe build and the Shadow DOM build alike.
const H = (window.__harness = { editors: {}, cspViolations: [], create: null, destroy: null });
document.addEventListener('securitypolicyviolation', (e) =>
  H.cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI }));

await import('/dist/wolken-rich-text-editor.es.min.js');

const CALLBACKS = ['onUpdate', 'onSelectionUpdate', 'onFocus', 'onBlur', 'onPaste', 'onDrop', 'onDestroy'];

function wire(el) {
  const rec = (H.editors[el.id] = { tiptap: null, events: [], aiCalls: [] });
  // Stub AI handler: deterministic, no network.
  el.onAiAsk = async ({ selectedText, instruction }) => {
    rec.aiCalls.push({ selectedText, instruction });
    return `AI[${instruction}]: ${selectedText}`;
  };
  return new Promise((resolve) => {
    el.addEventListener('ready', async () => {
      for (const name of CALLBACKS) {
        await el[name]((editor) => {
          rec.tiptap = editor;
          rec.events.push(name);
        });
      }
      await el.setContent(el.dataset.initial ?? '<p>hello world</p>');
      // Wait until the update callback delivered the Tiptap instance.
      const start = Date.now();
      while (!rec.tiptap && Date.now() - start < 5000) await new Promise((r) => setTimeout(r, 20));
      rec.events.length = 0;
      resolve();
    }, { once: true });
  });
}

await Promise.all(Array.from(document.querySelectorAll('wolken-rich-text-editor')).map(wire));

// Leak test helpers: create and remove editors dynamically.
H.create = async (id, attrs = {}) => {
  const el = document.createElement('wolken-rich-text-editor');
  el.id = id;
  for (const [k, v] of Object.entries({ 'show-toolbar': 'true', height: '200px', ...attrs })) el.setAttribute(k, v);
  const done = wire(el);
  document.getElementById('dynamic').appendChild(el);
  await done;
};
H.destroy = (id) => {
  document.getElementById(id)?.remove();
  delete H.editors[id];
};

window.__ready = true;
