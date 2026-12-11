// Test page script (external file, so the host CSP needs no 'unsafe-inline' for scripts).
window.__violations = [];
const record = (where) => (e) => window.__violations.push({ where, directive: e.violatedDirective, blocked: e.blockedURI, sample: e.sample });
document.addEventListener('securitypolicyviolation', record('host'));

await import('/dist/wolken-rich-text-editor.es.min.js');

const el = document.getElementById('ed');
el.addEventListener('ready', async () => {
  // The editor lives in the host document's shadow root now, under the host CSP. Violation events are composed
  // and reach the document listener above; non-composed ones (if a browser fires them so) are recorded here.
  el.shadowRoot.addEventListener('securitypolicyviolation', (e) => { if (!e.composed) record('editor')(e); });
  await el.onUpdate((editor) => { window.__tiptap = editor; });
  await el.onSelectionUpdate((editor) => { window.__tiptap = editor; });
  await el.setContent('<p>hello world</p>');
  window.__ready = true;
});
