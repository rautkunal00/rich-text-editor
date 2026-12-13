<script setup lang="ts">
import { ref } from 'vue';
import {
  RichTextEditor,
  type AiAskHandler,
  type ContentFormat,
  type ImageUploadHandler,
  type RichTextEditorExposed,
} from '@rautkunal00/rich-text-editor-vue';

const INITIAL_CONTENT = `
  <h2>RTE Editor in Vue 3</h2>
  <p>Bound with <code>v-model</code>: the output below is a Vue <code>ref</code>, updated on every change.</p>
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

const editor = ref<RichTextEditorExposed | null>(null);
const content = ref(INITIAL_CONTENT);
const format = ref<ContentFormat>('html');
const disabled = ref(false);
const ready = ref(false);
const events = ref<string[]>([]);

const log = (entry: string) => {
  events.value = [`${new Date().toLocaleTimeString()}  ${entry}`, ...events.value].slice(0, 6);
};

function onReady() {
  ready.value = true;
  log('ready');
}
</script>

<template>
  <div class="page">
    <header>
      <h1>@rautkunal00/rich-text-editor-vue</h1>
      <p>Vue 3 <code>&lt;RichTextEditor&gt;</code> wrapper over the core <code>dist</code> build.</p>
    </header>

    <RichTextEditor
      ref="editor"
      v-model="content"
      :format="format"
      :disabled="disabled"
      height="280px"
      display-word-count
      resize
      :on-image-upload="demoImageUpload"
      :on-ai-ask="demoAiAsk"
      @ready="onReady"
      @focus="log('focus')"
      @blur="log('blur')"
    />

    <div class="controls">
      <button id="toggle-disabled" @click="disabled = !disabled">{{ disabled ? 'Enable' : 'Disable' }} editor</button>
      <button id="set-value" @click="content = '<p>Content replaced through <strong>v-model</strong>.</p>'">
        Set value via v-model
      </button>
      <button
        id="set-content"
        @click="editor?.setContent('<p>Content replaced through the exposed <code>setContent()</code>.</p>', { format: 'html' })"
      >
        Set content via ref
      </button>
      <label>
        Value format
        <!-- The wrapper re-reads the document in the new format and updates v-model itself -->
        <select id="format" v-model="format">
          <option value="html">HTML</option>
          <option value="markdown">Markdown</option>
        </select>
      </label>
      <span class="status">ready: <b id="ready">{{ ready }}</b></span>
    </div>

    <section class="panels">
      <div>
        <h2>Live {{ format === 'markdown' ? 'Markdown' : 'HTML' }} value (v-model)</h2>
        <pre id="value">{{ content }}</pre>
      </div>
      <div>
        <h2>Events</h2>
        <pre id="events">{{ events.join('\n') }}</pre>
      </div>
    </section>
  </div>
</template>
