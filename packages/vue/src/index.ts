import type { App } from 'vue';
import { RichTextEditor } from './RichTextEditor';

export { RichTextEditor };
export type { RichTextEditorExposed } from './RichTextEditor';
export type {
  AiAskHandler,
  AiAskPayload,
  ContentFormat,
  ImageUploadHandler,
} from '@rautkunal00/rich-text-editor';

/** Optional plugin: `app.use(RichTextEditorPlugin)` registers `<RichTextEditor>` globally. */
export const RichTextEditorPlugin = {
  install(app: App) {
    app.component('RichTextEditor', RichTextEditor);
  },
};
