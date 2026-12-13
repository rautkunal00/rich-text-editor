import { useRef, useState } from 'react';
import {
  RichTextEditor,
  type AiAskHandler,
  type ContentFormat,
  type ImageUploadHandler,
  type RichTextEditorHandle,
} from '@rautkunal00/rich-text-editor-react';

const INITIAL_CONTENT = `
  <h2>RTE Editor in React</h2>
  <p>This is a <strong>controlled</strong> <code>&lt;RichTextEditor&gt;</code>: the output below is React state, updated through <code>onChange</code>.</p>
  <ul><li>Bullet and numbered lists</li><li>Tables</li><li>Images</li><li>Text color &amp; highlight</li></ul>
`;

// Demo-only "upload": reads the file as a data URL instead of calling a backend.
// Replace with a real upload request in your app.
const demoImageUpload: ImageUploadHandler = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

// Demo-only "AI": returns canned text instead of calling a model.
// Replace with a request to your own backend (which holds the API key).
const demoAiAsk: AiAskHandler = async ({ selectedText, instruction }) => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  return selectedText
    ? `[${instruction}] ${selectedText.split(' ').reverse().join(' ')}`
    : `[${instruction}] Generated placeholder text from the demo AI handler.`;
};

export function App() {
  const editorRef = useRef<RichTextEditorHandle>(null);
  const [value, setValue] = useState(INITIAL_CONTENT);
  const [format, setFormat] = useState<ContentFormat>('html');
  const [disabled, setDisabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState<string[]>([]);

  const log = (entry: string) => setEvents((list) => [`${new Date().toLocaleTimeString()}  ${entry}`, ...list].slice(0, 6));

  return (
    <div className="page">
      <header>
        <h1>@rautkunal00/rich-text-editor-react</h1>
        <p>React {`<RichTextEditor>`} wrapper over the core <code>dist</code> build.</p>
      </header>

      <RichTextEditor
        ref={editorRef}
        value={value}
        format={format}
        disabled={disabled}
        height="280px"
        displayWordCount
        resize
        onImageUpload={demoImageUpload}
        onAiAsk={demoAiAsk}
        onChange={setValue}
        onReady={() => {
          setReady(true);
          log('ready');
        }}
        onFocus={() => log('focus')}
        onBlur={() => log('blur')}
      />

      <div className="controls">
        <button id="toggle-disabled" onClick={() => setDisabled((d) => !d)}>
          {disabled ? 'Enable' : 'Disable'} editor
        </button>
        <button id="set-value" onClick={() => setValue('<p>Content replaced from <strong>React state</strong>.</p>')}>
          Set value from state
        </button>
        <button
          id="set-content"
          onClick={() => editorRef.current?.setContent('<p>Content replaced through <code>ref.setContent()</code>.</p>', { format: 'html' })}
        >
          Set content via ref
        </button>
        <label>
          Value format{' '}
          <select id="format" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
            <option value="html">HTML</option>
            <option value="markdown">Markdown</option>
          </select>
        </label>
        <span className="status">
          ready: <b id="ready">{String(ready)}</b>
        </span>
      </div>

      <section className="panels">
        <div>
          <h2>Live {format === 'markdown' ? 'Markdown' : 'HTML'} value</h2>
          <pre id="value">{value}</pre>
        </div>
        <div>
          <h2>Events</h2>
          <pre id="events">{events.join('\n')}</pre>
        </div>
      </section>
    </div>
  );
}
